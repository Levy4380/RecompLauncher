//! Fork: the PC's screen modes, picked from the quick menu over a game. They come from
//! `control-pantallas`, the user's own tool (installed in /usr/local/bin): the connected screens
//! make a group, and each group has the modes it can be in, one of them current. Only the tool's
//! `--tsv` output is read, and a mode is changed only through `control-pantallas mode set`, so the
//! tool stays the one place that touches the screens.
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

/// `current --tsv`: group, mode, the group's default, who changed it, when. The group's name only.
fn group_of(tsv: &str) -> String {
    let line = tsv.lines().next().unwrap_or_default();
    line.split('\t').next().unwrap_or_default().trim().to_string()
}

/// `mode list --tsv`: one mode a line, name, then 1 or 0 for current and for the group's default.
fn modes_of(tsv: &str) -> Vec<Value> {
    let mut modes = vec![];
    for line in tsv.lines() {
        let cols: Vec<&str> = line.split('\t').map(str::trim).collect();
        let Some(name) = cols.first().filter(|n| !n.is_empty()) else { continue };
        let on = |i: usize| cols.get(i).is_some_and(|v| *v == "1");
        modes.push(json!({ "name": name, "current": on(1), "default": on(2) }));
    }
    modes
}

async fn state() -> Res<Value> {
    let group = group_of(&run(&["current", "--tsv"]).await?);
    let modes = modes_of(&run(&["mode", "list", "--tsv"]).await?);
    Ok(json!({ "group": group, "modes": modes }))
}

/// The current group and its modes: `{group, modes: [{name, current, default}]}`.
#[tauri::command]
pub async fn screens_state() -> Res<Value> {
    state().await
}

/// Changes to one of the current group's modes, then says how things are after it.
#[tauri::command]
pub async fn screens_set(mode: String) -> Res<Value> {
    // Only a mode the tool itself listed: never a name made up on the way here.
    let modes = modes_of(&run(&["mode", "list", "--tsv"]).await?);
    let known = modes.iter().any(|m| m["name"] == mode.as_str());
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
    fn group_is_the_first_column() {
        assert_eq!(group_of("living\tdesk\tdesk\tpersonal\t1797809616\n"), "living");
    }

    #[test]
    fn no_group_reads_as_empty() {
        assert_eq!(group_of(""), "");
    }

    #[test]
    fn modes_read_current_and_default() {
        let modes = modes_of("desk\t1\t1\ncouch\t0\t0\n\n");
        assert_eq!(modes, vec![
            json!({ "name": "desk", "current": true, "default": true }),
            json!({ "name": "couch", "current": false, "default": false }),
        ]);
    }
}
