use crate::AppConfig;
use tauri::ipc::{CapabilityBuilder, RuntimeCapability};
use tauri::utils::acl::capability::{Capability, CapabilityFile};

pub(crate) fn configure(
    config: &AppConfig,
    tauri_config: &mut tauri::Config,
) -> Result<(), Box<dyn std::error::Error>> {
    if config.allow_open_path {
        let opener = tauri_config
            .plugins
            .0
            .entry("opener".into())
            .or_insert_with(|| serde_json::json!({}));
        let opener = opener
            .as_object_mut()
            .ok_or("The opener plugin configuration must be an object")?;
        opener.insert("requireLiteralLeadingDot".into(), false.into());
    }
    Ok(())
}

/// Apply only the path grant to the same app windows, with no inferred aliases.
pub fn open_path_capability(base: &Capability, entry_origins: Vec<String>) -> Capability {
    let mut builder = CapabilityBuilder::new("pake-open-path")
        .webviews(&base.webviews)
        .windows(&base.windows)
        .permission_scoped(
            "opener:allow-open-path",
            vec![serde_json::json!({ "path": "**" })],
            Vec::new(),
        );
    for origin in entry_origins {
        builder = builder.remote(origin);
    }
    let CapabilityFile::Capability(opener) = builder.build() else {
        unreachable!("CapabilityBuilder produces one capability");
    };
    opener
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn config_defaults_off_and_preserves_unrelated_plugin_settings() {
        let mut config: AppConfig = serde_json::from_str("{}").unwrap();
        assert!(!config.allow_open_path);
        let mut tauri_config: tauri::Config = serde_json::from_value(serde_json::json!({
            "identifier": "com.pake.any-app",
            "plugins": { "opener": { "requireLiteralLeadingDot": true, "other": 1 } }
        }))
        .unwrap();
        let baseline = tauri_config.plugins.0.clone();
        configure(&config, &mut tauri_config).unwrap();
        assert_eq!(tauri_config.plugins.0, baseline);
        config.allow_open_path = true;
        configure(&config, &mut tauri_config).unwrap();
        assert_eq!(
            tauri_config.plugins.0["opener"]["requireLiteralLeadingDot"],
            false
        );
        assert_eq!(tauri_config.plugins.0["opener"]["other"], 1);
    }
}
