//! Metadata-first bundled Agent Skills. Only named resources can be read.
use ts_rs::TS;
use serde::Deserialize;
use serde_json::{Value, json};

/// (name, SKILL.md body, optional named resource as (resource name, contents)).
type BundledSkill = (
    &'static str,
    &'static str,
    Option<(&'static str, &'static str)>,
);

const SKILLS: &[BundledSkill] = &[
    (
        "chart-creation",
        include_str!("../skills/chart-creation/SKILL.md"),
        Some((
            "references/examples.md",
            include_str!("../skills/chart-creation/references/examples.md"),
        )),
    ),
    (
        "data-analysis",
        include_str!("../skills/data-analysis/SKILL.md"),
        Some((
            "references/sql.md",
            include_str!("../skills/data-analysis/references/sql.md"),
        )),
    ),
    (
        "telecom-report",
        include_str!("../skills/telecom-report/SKILL.md"),
        Some((
            "references/metrics.md",
            include_str!("../skills/telecom-report/references/metrics.md"),
        )),
    ),
    ("bilan", include_str!("../skills/bilan/SKILL.md"), None),
    ("ecarts", include_str!("../skills/ecarts/SKILL.md"), None),
    ("qualite", include_str!("../skills/qualite/SKILL.md"), None),
    (
        "passation",
        include_str!("../skills/passation/SKILL.md"),
        None,
    ),
];

#[derive(Deserialize, TS)]

#[ts(export, optional_fields)]
#[serde(rename_all = "camelCase")]
struct Metadata {
    name: String,
    description: String,
    #[serde(default)]
    allowed_tools: Option<Vec<String>>,
}

pub fn is_playbook(name: &str) -> bool {
    matches!(name, "bilan" | "ecarts" | "qualite" | "passation")
}

pub fn playbook_allowed_tools(name: &str) -> Option<Vec<String>> {
    if !is_playbook(name) {
        return None;
    }
    let (_, body, _) = SKILLS.iter().find(|(id, _, _)| *id == name)?;
    let meta = metadata(name, body).ok()?;
    meta.allowed_tools
}

fn metadata(folder: &str, text: &str) -> Result<Metadata, String> {
    let rest = text
        .strip_prefix("---\n")
        .ok_or("Missing skill frontmatter")?;
    let (yaml, _) = rest
        .split_once("\n---\n")
        .ok_or("Unclosed skill frontmatter")?;
    let meta: Metadata = serde_yaml_ng::from_str(yaml).map_err(|e| e.to_string())?;
    if meta.name != folder
        || meta.name.len() > 64
        || meta.name.is_empty()
        || meta.name.starts_with('-')
        || meta.name.ends_with('-')
        || meta.name.contains("--")
        || !meta
            .name
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
        || meta.description.trim().is_empty()
        || meta.description.chars().count() > 1024
    {
        return Err("Invalid Agent Skills metadata".into());
    }
    Ok(meta)
}

pub fn catalog() -> Result<String, String> {
    let entries = SKILLS
        .iter()
        .map(|(name, body, _)| {
            let meta = metadata(name, body)?;
            Ok(json!({"name": meta.name, "description": meta.description, "entrypoint":"SKILL.md"}))
        })
        .collect::<Result<Vec<Value>, String>>()?;
    Ok(json!(entries).to_string())
}

pub fn read(name: &str, resource: &str) -> Result<String, String> {
    let (_, body, reference) = SKILLS
        .iter()
        .find(|(id, _, _)| *id == name)
        .ok_or("Unknown skill; use a catalog name")?;
    metadata(name, body)?;
    if resource == "SKILL.md" {
        return Ok(body.to_string());
    }
    if let Some((ref_path, ref_body)) = reference {
        if resource == *ref_path {
            return Ok((*ref_body).to_string());
        }
        return Err(format!(
            "Invalid skill resource {resource:?}. Allowed for {name}: SKILL.md, {ref_path}. read_skill reads instruction files only. For report channels call get_report_context with {{\"section\":\"canals\"}}; first load telecom-report/SKILL.md if needed."
        ));
    }
    Err(format!(
        "Invalid skill resource {resource:?}. Allowed for {name}: SKILL.md."
    ))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn report_sections_are_redirected_to_the_data_tool() {
        let error = read("telecom-report", "canals").unwrap_err();
        assert!(error.contains("get_report_context"));
        assert!(error.contains("references/metrics.md"));
        assert!(
            read("chart-creation", "SKILL.md")
                .unwrap()
                .contains("channel_count")
        );
        assert!(!catalog().unwrap().contains("channel_count"));
    }

    #[test]
    fn discovery_is_metadata_only_and_reads_are_scoped() {
        let catalog = catalog().unwrap();
        assert!(!catalog.contains("GROUP BY"));
        assert!(
            read("data-analysis", "SKILL.md")
                .unwrap()
                .contains("references/sql.md")
        );
        assert!(
            read("data-analysis", "references/sql.md")
                .unwrap()
                .contains("GROUP BY")
        );
        for (name, path) in [
            ("data-analysis", "../telecom-report/SKILL.md"),
            ("telecom-report", "references/sql.md"),
            ("missing", "SKILL.md"),
            ("data-analysis", "/etc/passwd"),
        ] {
            assert!(read(name, path).is_err());
        }
        assert!(metadata("x", "---\nname: wrong\ndescription: test\n---\nbody").is_err());
        assert!(metadata("x", "body").is_err());
    }

    #[test]
    fn playbooks_are_metadata_only_in_catalog_and_readable_on_demand() {
        let cat = catalog().unwrap();
        for pb in ["bilan", "ecarts", "qualite", "passation"] {
            assert!(cat.contains(&format!("\"name\":\"{pb}\"")), "missing {pb}");
            assert!(is_playbook(pb));
            assert!(playbook_allowed_tools(pb).is_some_and(|t| !t.is_empty()));
            let body = read(pb, "SKILL.md").unwrap();
            assert!(body.contains("Exécute le playbook"));
            assert!(read(pb, "references/missing.md").is_err());
        }
        // Catalog must never inject playbook body instructions at boot.
        assert!(!cat.contains("Exécute le playbook"));
    }
}
