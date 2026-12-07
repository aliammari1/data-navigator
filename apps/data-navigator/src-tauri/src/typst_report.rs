use ts_rs::TS;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::fmt::Write as _;
use tauri::State;
use typst::diag::{FileError, FileResult};
use typst::foundations::{Bytes, Datetime, Duration};
use typst::syntax::{FileId, RootedPath, Source, VirtualPath, VirtualRoot};
use typst::text::{Font, FontBook};
use typst::utils::LazyHash;
use typst::{Library, LibraryExt, World};

struct MinimalTypstWorld {
    library: LazyHash<Library>,
    book: LazyHash<FontBook>,
    fonts: Vec<Font>,
    source: Source,
}

impl MinimalTypstWorld {
    fn new(markup: String) -> Self {
        let mut book = FontBook::new();
        let mut fonts = Vec::new();
        for data in typst_assets::fonts() {
            let buffer = Bytes::new(data);
            for font in Font::iter(buffer) {
                book.push(font.info().clone());
                fonts.push(font);
            }
        }
        let vpath = VirtualPath::new("report.typ").expect("static virtual path");
        let id = FileId::new(RootedPath::new(VirtualRoot::Project, vpath));
        Self {
            library: LazyHash::new(Library::default()),
            book: LazyHash::new(book),
            fonts,
            source: Source::new(id, markup),
        }
    }
}

impl World for MinimalTypstWorld {
    fn library(&self) -> &LazyHash<Library> {
        &self.library
    }

    fn book(&self) -> &LazyHash<FontBook> {
        &self.book
    }

    fn main(&self) -> FileId {
        self.source.id()
    }

    fn source(&self, id: FileId) -> FileResult<Source> {
        if id == self.source.id() {
            Ok(self.source.clone())
        } else {
            Err(FileError::NotFound(id.vpath().get_without_slash().into()))
        }
    }

    fn file(&self, id: FileId) -> FileResult<Bytes> {
        if id == self.source.id() {
            Ok(Bytes::from_string(self.source.text().to_string()))
        } else {
            Err(FileError::NotFound(id.vpath().get_without_slash().into()))
        }
    }

    fn font(&self, index: usize) -> Option<Font> {
        self.fonts.get(index).cloned()
    }

    fn today(&self, _offset: Option<Duration>) -> Option<Datetime> {
        let now = chrono::Utc::now();
        Datetime::from_ymd(
            now.format("%Y").to_string().parse().ok()?,
            now.format("%m").to_string().parse().ok()?,
            now.format("%d").to_string().parse().ok()?,
        )
    }
}

fn escape_typst(s: &str) -> String {
    s.replace('\\', "\\\\")
        .replace('#', "\\#")
        .replace('*', "\\*")
        .replace('_', "\\_")
        .replace('$', "\\$")
        .replace('<', "\\<")
        .replace('>', "\\>")
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct TypstSectionInput {
    pub heading: String,
    pub body: String,
}

#[derive(Debug, Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
pub struct TypstReportInput {
    pub title: String,
    pub subtitle: Option<String>,
    pub sections: Vec<TypstSectionInput>,
    pub target_path: String,
}

#[derive(Debug, Serialize, TS)]
#[ts(export)]
#[serde(rename_all = "camelCase")]
pub struct TypstExportResult {
    pub path: String,
    pub bytes: usize,
    pub pages: usize,
}

/// Typst markup for a report. Every user-supplied string goes through `escape_typst`, so report text can
/// never run Typst code.
fn report_markup(input: &TypstReportInput) -> String {
    let mut markup =
        String::from("#set page(paper: \"a4\", margin: 2cm)\n#set text(size: 10.5pt)\n");
    let _ = write!(markup, "= {}\n\n", escape_typst(&input.title));
    if let Some(sub) = input.subtitle.as_deref().filter(|s| !s.trim().is_empty()) {
        let _ = write!(markup, "_{}_\n\n#line(length: 100%)\n\n", escape_typst(sub));
    }
    for sec in &input.sections {
        let _ = write!(
            markup,
            "== {}\n\n{}\n\n",
            escape_typst(&sec.heading),
            escape_typst(&sec.body)
        );
    }
    markup
}

/// Compile an executive PDF report natively in Rust via Typst (`typst` + `typst-pdf` + embedded fonts).
#[tauri::command]
pub fn pdf_export_typst_report(
    input: TypstReportInput,
    state: State<'_, AppState>,
) -> Result<TypstExportResult, String> {
    state.ensure_unlocked()?;
    if input.sections.len() > 200 {
        return Err("Report exceeds maximum section count (200).".to_string());
    }
    let safe_target = crate::fs_ops::verify_save_target_allowed(&state, &input.target_path)?;

    let world = MinimalTypstWorld::new(report_markup(&input));
    let doc = typst::compile(&world)
        .output
        .map_err(|errs| format!("Typst compile error: {errs:?}"))?;
    let pdf_bytes = typst_pdf::pdf(&doc, &typst_pdf::PdfOptions::default())
        .map_err(|errs| format!("Typst PDF encode error: {errs:?}"))?;
    let pages = doc.pages().len();

    let tmp = safe_target.with_extension("pdf.tmp");
    std::fs::write(&tmp, &pdf_bytes).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &safe_target).map_err(|e| {
        let _ = std::fs::remove_file(&tmp);
        e.to_string()
    })?;

    Ok(TypstExportResult {
        path: safe_target.to_string_lossy().to_string(),
        bytes: pdf_bytes.len(),
        pages,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn report_markup_escapes_user_text() {
        let input = TypstReportInput {
            title: "Revenue #1 *draft*".into(),
            subtitle: Some("Q3 <internal> $total".into()),
            sections: vec![TypstSectionInput {
                heading: "Notes_v2".into(),
                body: "#import \"evil.typ\"\\ end".into(),
            }],
            target_path: "/tmp/report.pdf".into(),
        };
        insta::assert_snapshot!(report_markup(&input), @r#"
        #set page(paper: "a4", margin: 2cm)
        #set text(size: 10.5pt)
        = Revenue \#1 \*draft\*

        _Q3 \<internal\> \$total_

        #line(length: 100%)

        == Notes\_v2

        \#import "evil.typ"\\ end
        "#);
    }
}
