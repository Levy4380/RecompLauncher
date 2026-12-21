//! Fork: the PC's screen modes, picked from the quick menu over a game. They come from
//! `control-pantallas`, the user's own tool (installed in /usr/local/bin): the connected screens
//! make a group, and each group has the modes it can be in, one of them current. Only the tool's
//! `state --json` is read (ids to compare, names to show), and a mode is changed only through
//! `control-pantallas mode set ID`, so the tool stays the one place that knows and touches the screens.
use crate::Error;
use serde_json::{json, Value};
use std::process::Stdio;
use std::time::Duration;

type Res<T> = Result<T, Error>;

const TOOL: &str = "control-pantallas";

/// Changing a mode checks the new layout before it keeps it, which can take a few seconds.
const WAIT: Duration = Duration::from_secs(20);

async fn run(args: &[&str]) -> Res<String> {
    let mut c = tokio::process::Command::new(TOOL);
    c.args(args).stdin(Stdio::null()).kill_on_drop(true);
    // The launcher's AppImage libraries would break the tool's own Python.
    crate::sysenv::clean_tokio(&mut c);
    let started = tokio::time::timeout(WAIT, c.output()).await;
    let out = started.map_err(|_| Error::Msg(format!("{TOOL} took too long to answer.")))?;
    let out = out.map_err(|e| match e.kind() {
        std::io::ErrorKind::NotFound => Error::Msg(format!("{TOOL} isn't installed.")),
        _ => Error::Io(e),
    })?;
    if out.status.success() {
        return Ok(String::from_utf8_lossy(&out.stdout).into_owned());
    }
    let said = String::from_utf8_lossy(&out.stderr).trim().to_string();
    let said = if said.is_empty() { format!("{TOOL} {} didn't work.", args.join(" ")) } else { said };
    Err(Error::Msg(said))
}

/// `state --json` is control-pantallas' one source of truth: every group and mode has an `id`, the
/// only thing compared or sent back, and a `name`, the only thing shown. Nothing here guesses a name
/// or knows a group: the menu gets the current group, its modes, and every group the tool has.
fn view(st: &Value) -> Value {
    let item = |v: &Value| json!({ "id": v["id"], "name": v["name"] });
    let group = &st["group"];
    let modes: Vec<Value> = group["modes"].as_array().map_or(vec![], |ms| {
        ms.iter()
            .filter(|m| m["id"].is_string())
            .map(|m| json!({ "id": m["id"], "name": m["name"], "current": m["current"] == true, "default": m["default"] == true }))
            .collect()
    });
    let groups: Vec<Value> = st["groups"].as_array().map_or(vec![], |gs| gs.iter().filter(|g| g["id"].is_string()).map(item).collect());
    json!({
        "group": if group["id"].is_string() { item(group) } else { Value::Null },
        "modes": modes,
        "groups": groups,
    })
}

async fn read() -> Res<Value> {
    let out = run(&["state", "--json"]).await?;
    serde_json::from_str(&out).map_err(|_| Error::Msg(format!("{TOOL} is too old for the launcher: update it (sudo ./update.sh).")))
}

async fn state() -> Res<Value> {
    Ok(view(&read().await?))
}

/// The current group and its modes: `{group: {id, name} | null, modes: [{id, name, current, default}],
/// groups: [{id, name}]}`.
#[tauri::command]
pub async fn screens_state() -> Res<Value> {
    state().await
}

/// Changes to one of the current group's modes, by id, then says how things are after it.
#[tauri::command]
pub async fn screens_set(mode: String) -> Res<Value> {
    // Only a mode the tool itself listed: never an id made up on the way here.
    let now = view(&read().await?);
    let known = now["modes"].as_array().is_some_and(|ms| ms.iter().any(|m| m["id"] == mode.as_str()));
    if !known {
        return Err(Error::Msg(format!("{mode} isn't one of this group's modes.")));
    }
    run(&["mode", "set", &mode]).await?;
    state().await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn view_keeps_ids_and_names() {
        let st = json!({
            "version": 1,
            "group": { "id": "living", "name": "Living", "modes": [
                { "id": "desk", "name": "Desk", "current": false, "default": true },
                { "id": "couch", "name": "Sofá", "current": true, "default": false },
            ] },
            "groups": [{ "id": "living", "name": "Living" }, { "id": "desktop", "name": "Escritorio" }],
        });
        assert_eq!(view(&st), json!({
            "group": { "id": "living", "name": "Living" },
            "modes": [
                { "id": "desk", "name": "Desk", "current": false, "default": true },
                { "id": "couch", "name": "Sofá", "current": true, "default": false },
            ],
            "groups": [{ "id": "living", "name": "Living" }, { "id": "desktop", "name": "Escritorio" }],
        }));
    }

    #[test]
    fn no_group_has_no_modes() {
        let st = json!({ "version": 1, "group": null, "groups": [{ "id": "living", "name": "Living" }] });
        let v = view(&st);
        assert_eq!(v["group"], Value::Null);
        assert_eq!(v["modes"], json!([]));
        assert_eq!(v["groups"], json!([{ "id": "living", "name": "Living" }]));
    }
}
