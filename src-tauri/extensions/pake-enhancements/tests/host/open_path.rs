// Included in the host config tests to exercise the packaged ACL manifest.
#[test]
fn open_path_includes_explicit_entries_even_when_one_is_an_alias() {
    let mut config = config_for("https://example.com");
    config.enhancements.allow_open_path = true;
    let mut second = config.windows[0].clone();
    second.url = "https://www.example.com/docs".into();
    config.windows.push(second);
    let capabilities = config.runtime_capabilities().unwrap().0;
    assert_eq!(capabilities.len(), 2);
    let opener = capabilities
        .iter()
        .find(|c| c.identifier == "pake-open-path")
        .unwrap();
    let remote = capabilities
        .iter()
        .find(|c| c.identifier == "pake-configured-origins")
        .unwrap();
    assert!(opener.local);
    assert_eq!(
        opener.remote.as_ref().unwrap().urls,
        ["https://example.com/*", "https://www.example.com/*"]
    );
    assert_eq!(opener.webviews, remote.webviews);
    assert_eq!(opener.windows, remote.windows);
    assert_eq!(
        serde_json::to_value(&opener.permissions).unwrap(),
        serde_json::json!([{
            "identifier": "opener:allow-open-path", "allow": [{ "path": "**" }], "deny": []
        }])
    );
}

#[test]
fn open_path_defaults_off_and_only_adds_the_requested_operation() {
    let mut config = config_for("https://example.com");
    assert!(!config.enhancements.allow_open_path);
    let command = "plugin:opener|open_path";
    for enabled in [false, true] {
        config.enhancements.allow_open_path = enabled;
        let acl = resolve(&config);
        for label in ["pake", "pake-1"] {
            assert_eq!(allows(&acl, command, label, None), enabled);
            assert_eq!(
                allows(&acl, command, label, Some("https://example.com")),
                enabled
            );
            for denied in [
                "http://example.com",
                "https://example.com:8443",
                "https://sub.example.com",
                "https://www.example.com",
                "https://evil.com",
            ] {
                assert!(!allows(&acl, command, label, Some(denied)));
            }
            assert!(allows(
                &acl,
                "plugin:opener|open_url",
                label,
                Some("https://www.example.com")
            ));
            assert!(!allows(
                &acl,
                "plugin:opener|reveal_item_in_dir",
                label,
                Some("https://example.com")
            ));
        }
        assert!(!allows(&acl, command, "unrelated", None));
        assert!(!allows(
            &acl,
            command,
            "unrelated",
            Some("https://example.com")
        ));
    }
}

#[test]
fn open_path_uses_configured_origins_and_also_supports_local_content() {
    for entry in [
        "http://127.0.0.1:8123",
        "http://[::1]:8123",
        "https://例子.测试",
    ] {
        let mut config = config_for(entry);
        config.enhancements.allow_open_path = true;
        let acl = resolve(&config);
        assert!(allows(&acl, "plugin:opener|open_path", "pake", Some(entry)));
        assert!(!allows(
            &acl,
            "plugin:opener|open_path",
            "pake",
            Some("http://127.0.0.1:8124")
        ));
    }
    let mut config = config_for("index.html");
    config.windows[0].url_type = "local".into();
    config.enhancements.allow_open_path = true;
    let acl = resolve(&config);
    assert!(allows(&acl, "plugin:opener|open_path", "pake", None));
    assert!(!allows(
        &acl,
        "plugin:opener|open_path",
        "pake",
        Some("https://example.com")
    ));
}
