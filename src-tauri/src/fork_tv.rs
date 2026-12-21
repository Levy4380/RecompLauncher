//! Fork: the TV, from the quick menu over a game and Big Picture's way out. It's driven by
//! `control-tv`, the user's own tool (installed in /usr/local/bin), which talks to the TV over ADB
//! and Android TV Remote. Only its `state --json` is read (it doesn't talk to the TV, so it answers
//! in a moment) and an action is run only through `control-tv action run ID`, with an id the tool
//! itself listed: the tool stays the one place that knows the TV and what each action does.
use crate::Error;
use serde_json::{json, Value};
use std::process::Stdio;
use std::time::Duration;

type Res<T> = Result<T, Error>;

const TOOL: &str = "control-tv";

/// An action can wake the TV and wait for it (HDMI inputs do), which takes a few seconds.
const WAIT: Duration = Duration::from_secs(20);

async fn run(args: &[&str]) -> Res<String> {
    let mut c = tokio::process::Command::new(TOOL);
    c.args(args).stdin(Stdio::null()).kill_on_drop(true);
    // The launcher's AppImage libraries would break the tool's own programs (adb, Python).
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

/// What the menu needs from `state --json`: the TV (null when none is set up) and its actions, each
/// with an `id` (the only thing sent back) and a `name` (the only thing shown). With no TV there's
/// nothing to run, so the actions are left out too and the menu doesn't offer the item.
fn view(st: &Value) -> Value {
    let tv = &st["tv"];
    if !tv.is_object() {
        return json!({ "tv": Value::Null, "actions": [] });
    }
    let actions: Vec<Value> = st["actions"].as_array().map_or(vec![], |acts| {
        acts.iter()
            .filter(|a| a["id"].is_string())
            .map(|a| json!({ "id": a["id"], "name": a["name"] }))
            .collect()
    });
    json!({ "tv": { "name": tv["name"] }, "actions": actions })
}

fn known(view: &Value, id: &str) -> bool {
    view["actions"].as_array().is_some_and(|acts| acts.iter().any(|a| a["id"] == id))
}

async fn state() -> Res<Value> {
    let out = run(&["state", "--json"]).await?;
    let st: Value = serde_json::from_str(&out).map_err(|_| Error::Msg(format!("{TOOL} is too old for the launcher: update it (sudo ./install.sh).")))?;
    Ok(view(&st))
}

/// The TV and its actions: `{tv: {name} | null, actions: [{id, name}]}`.
#[tauri::command]
pub async fn tv_state() -> Res<Value> {
    state().await
}

/// Runs one of the TV's actions, by id.
#[tauri::command]
pub async fn tv_run(id: String) -> Res<()> {
    // Only an action the tool itself listed: never an id made up on the way here.
    if !known(&state().await?, &id) {
        return Err(Error::Msg(format!("{id} isn't one of control-tv's actions.")));
    }
    run(&["action", "run", &id]).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn view_keeps_ids_and_names() {
        let st = json!({
            "version": 1,
            "tv": { "name": "Living", "ip": "192.168.1.7", "id": "", "adb": "device", "saved": false },
            "saved": null,
            "actions": [
                { "id": "volumen-mas", "name": "Subir volumen", "steps": ["volume_up"] },
                { "id": "apagar", "name": "Apagar", "steps": ["sleep"] },
            ],
            "remote": null,
        });
        assert_eq!(view(&st), json!({
            "tv": { "name": "Living" },
            "actions": [{ "id": "volumen-mas", "name": "Subir volumen" }, { "id": "apagar", "name": "Apagar" }],
        }));
    }

    #[test]
    fn no_tv_has_no_actions() {
        let st = json!({ "version": 1, "tv": null, "actions": [{ "id": "apagar", "name": "Apagar", "steps": ["sleep"] }] });
        assert_eq!(view(&st), json!({ "tv": null, "actions": [] }));
    }

    #[test]
    fn an_action_without_an_id_is_left_out() {
        let st = json!({ "version": 1, "tv": { "name": "Living" }, "actions": [{ "name": "Broken" }, { "id": "inicio", "name": "Inicio" }] });
        assert_eq!(view(&st)["actions"], json!([{ "id": "inicio", "name": "Inicio" }]));
    }

    #[test]
    fn only_listed_actions_are_known() {
        let v = json!({ "tv": { "name": "Living" }, "actions": [{ "id": "inicio", "name": "Inicio" }] });
        assert!(known(&v, "inicio"));
        assert!(!known(&v, "rm -rf"));
    }
}
