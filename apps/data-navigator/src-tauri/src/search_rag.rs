use ts_rs::TS;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::Path;
use tantivy::collector::TopDocs;
use tantivy::query::QueryParser;
use tantivy::schema::{Field, STORED, STRING, Schema, TEXT, Value};
use tantivy::{Index, ReloadPolicy, TantivyDocument, Term, doc};
use tauri::State;

struct RagFields {
    doc_id: Field,
    title: Field,
    kind: Field,
    body: Field,
}

fn open_rag_index(data_dir: &Path) -> Result<(Index, RagFields), String> {
    let dir = data_dir.join("search_index");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;

    let mut builder = Schema::builder();
    let _ = builder.add_text_field("doc_id", STRING | STORED);
    let _ = builder.add_text_field("title", TEXT | STORED);
    let _ = builder.add_text_field("kind", STRING | STORED);
    let _ = builder.add_text_field("body", TEXT | STORED);
    let schema = builder.build();

    let index = if dir.join("meta.json").exists() {
        Index::open_in_dir(&dir).map_err(|e| format!("Failed to open Tantivy index: {e}"))?
    } else {
        Index::create_in_dir(&dir, schema)
            .map_err(|e| format!("Failed to create Tantivy index: {e}"))?
    };

    let s = index.schema();
    let fields = RagFields {
        doc_id: s.get_field("doc_id").map_err(|e| e.to_string())?,
        title: s.get_field("title").map_err(|e| e.to_string())?,
        kind: s.get_field("kind").map_err(|e| e.to_string())?,
        body: s.get_field("body").map_err(|e| e.to_string())?,
    };
    Ok((index, fields))
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct RagDocumentInput {
    pub doc_id: String,
    pub title: String,
    pub kind: String,
    pub body: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct RagSearchHit {
    pub doc_id: String,
    pub title: String,
    pub kind: String,
    pub snippet: String,
    pub score: f32,
    pub offset: usize,
}

/// Best-effort indexing helper called when datasets are registered so RAG immediately finds them.
pub fn index_dataset_schema_best_effort(data_dir: &Path, doc_id: &str, title: &str, body: &str) {
    if let Ok((index, fields)) = open_rag_index(data_dir) {
        if let Ok(mut writer) = index.writer::<TantivyDocument>(15_000_000) {
            writer.delete_term(Term::from_field_text(fields.doc_id, doc_id));
            let _ = writer.add_document(doc!(
                fields.doc_id => doc_id,
                fields.title => title,
                fields.kind => "dataset",
                fields.body => body,
            ));
            let _ = writer.commit();
            let _ = writer.wait_merging_threads();
        }
    }
}

#[tauri::command]
pub fn rag_index_document(
    input: RagDocumentInput,
    state: State<'_, AppState>,
) -> Result<(), String> {
    state.ensure_unlocked()?;
    let (index, fields) = open_rag_index(&state.data_dir)?;
    let mut writer = index.writer(25_000_000).map_err(|e| e.to_string())?;
    writer.delete_term(Term::from_field_text(fields.doc_id, &input.doc_id));
    writer
        .add_document(doc!(
            fields.doc_id => input.doc_id,
            fields.title => input.title,
            fields.kind => input.kind,
            fields.body => input.body,
        ))
        .map_err(|e| e.to_string())?;
    writer.commit().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn rag_delete_document(doc_id: String, state: State<'_, AppState>) -> Result<(), String> {
    state.ensure_unlocked()?;
    let (index, fields) = open_rag_index(&state.data_dir)?;
    let mut writer: tantivy::IndexWriter<TantivyDocument> =
        index.writer(15_000_000).map_err(|e| e.to_string())?;
    writer.delete_term(Term::from_field_text(fields.doc_id, &doc_id));
    writer.commit().map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn rag_search(
    query: String,
    limit: Option<usize>,
    state: State<'_, AppState>,
) -> Result<Vec<RagSearchHit>, String> {
    state.ensure_unlocked()?;
    search_at(&state.data_dir, &query, limit)
}

fn search_at(
    data_dir: &Path,
    query: &str,
    limit: Option<usize>,
) -> Result<Vec<RagSearchHit>, String> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }
    let (index, fields) = open_rag_index(data_dir)?;
    let reader = index
        .reader_builder()
        .reload_policy(ReloadPolicy::OnCommitWithDelay)
        .try_into()
        .map_err(|e| e.to_string())?;
    let searcher = reader.searcher();
    let parser = QueryParser::for_index(&index, vec![fields.title, fields.body]);
    let parsed = parser.parse_query(trimmed).map_err(|e| e.to_string())?;
    let top_docs = searcher
        .search(
            &parsed,
            &TopDocs::with_limit(limit.unwrap_or(10).clamp(1, 50)).order_by_score(),
        )
        .map_err(|e| e.to_string())?;

    let mut snippets = tantivy::snippet::SnippetGenerator::create(&searcher, &*parsed, fields.body)
        .map_err(|e| e.to_string())?;
    snippets.set_max_num_chars(400);
    let mut hits = Vec::with_capacity(top_docs.len());
    for (score, addr) in top_docs {
        if let Ok(doc) = searcher.doc::<TantivyDocument>(addr) {
            let get_str = |f: Field| {
                doc.get_first(f)
                    .and_then(|v| v.as_str())
                    .unwrap_or("")
                    .to_string()
            };
            let body = get_str(fields.body);
            let snippet = snippets.snippet_from_doc(&doc);
            let offset = body[..snippet.fragment_range().start].chars().count();
            hits.push(RagSearchHit {
                doc_id: get_str(fields.doc_id),
                title: get_str(fields.title),
                kind: get_str(fields.kind),
                snippet: snippet.fragment().to_string(),
                offset,
                score,
            });
        }
    }
    Ok(hits)
}

/// Read only indexed content, never a model-supplied filesystem path.
pub fn read_document(
    doc_id: &str,
    offset: usize,
    state: State<'_, AppState>,
) -> Result<String, String> {
    state.ensure_unlocked()?;
    read_document_at(&state.data_dir, doc_id, offset)
}

fn read_document_at(data_dir: &Path, doc_id: &str, offset: usize) -> Result<String, String> {
    let (index, fields) = open_rag_index(data_dir)?;
    let reader = index.reader().map_err(|e| e.to_string())?;
    let searcher = reader.searcher();
    let query = tantivy::query::TermQuery::new(
        Term::from_field_text(fields.doc_id, doc_id),
        tantivy::schema::IndexRecordOption::Basic,
    );
    let hits = searcher
        .search(&query, &TopDocs::with_limit(1).order_by_score())
        .map_err(|e| e.to_string())?;
    let (_, addr) = hits.first().ok_or("Document not found; search again")?;
    let doc = searcher
        .doc::<TantivyDocument>(*addr)
        .map_err(|e| e.to_string())?;
    let body = doc
        .get_first(fields.body)
        .and_then(|v| v.as_str())
        .unwrap_or("");
    let length = body.chars().count();
    if offset > length {
        return Err("Offset exceeds document length".into());
    }
    let content: String = body.chars().skip(offset).take(2400).collect();
    let end = offset + content.chars().count();
    Ok(serde_json::json!({"docId":doc_id,"content":content,"offset":offset,"nextOffset":if end < length {Some(end)} else {None}}).to_string())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn search_finds_passages_beyond_the_document_prefix() {
        let dir = std::env::temp_dir().join(format!("moudir-rag-{}", uuid::Uuid::new_v4()));
        index_dataset_schema_best_effort(
            &dir,
            "synthetic",
            "Fixture",
            &format!(
                "{} revenue means successful amount",
                "unrelated text ".repeat(100)
            ),
        );
        let hits = search_at(&dir, "revenue", Some(3)).unwrap();
        assert_eq!(hits.len(), 1);
        assert!(hits[0].snippet.contains("revenue"));
        assert!(hits[0].offset > 280);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn indexed_document_reads_are_paged_and_unicode_safe() {
        let dir = std::env::temp_dir().join(format!("moudir-rag-{}", uuid::Uuid::new_v4()));
        index_dataset_schema_best_effort(
            &dir,
            "synthetic",
            "Fixture",
            &format!("{} revenue definition", "é".repeat(2500)),
        );
        let page: serde_json::Value =
            serde_json::from_str(&read_document_at(&dir, "synthetic", 2400).unwrap()).unwrap();
        assert_eq!(
            page,
            serde_json::json!({"docId":"synthetic","content":format!("{} revenue definition", "é".repeat(100)),"offset":2400,"nextOffset":null})
        );
        assert!(read_document_at(&dir, "missing", 0).is_err());
        assert!(read_document_at(&dir, "synthetic", 99999).is_err());
        let _ = std::fs::remove_dir_all(dir);
    }
}
