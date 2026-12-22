use super::*;

#[derive(Clone, Serialize, Deserialize)]
pub struct Collection {
    pub id: u32,
    pub(crate) name: String,
    color: String,
    #[serde(default)]
    icon: Option<String>,
    #[serde(default)]
    theme: Option<String>,
    pub(super) collapsed: bool,
    last: Option<u32>,
}

pub(super) fn default_spaces() -> Vec<Collection> {
    vec![Collection {
        id: 0,
        name: "Space".into(),
        color: "#64748b".into(),
        icon: None,
        theme: None,
        collapsed: false,
        last: None,
    }]
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum Organization {
    CloseTabs {
        ids: Vec<u32>,
    },
    Pin {
        ids: Vec<u32>,
        pinned: bool,
    },
    Group {
        ids: Vec<u32>,
        name: String,
        color: String,
    },
    Space {
        icon: Option<String>,
        #[serde(default)]
        theme: Option<String>,
        name: String,
        color: String,
    },
    Order {
        id: u32,
        index: usize,
    },
    Rename {
        icon: Option<String>,
        #[serde(default)]
        theme: Option<String>,
        id: u32,
        name: String,
        color: String,
    },
    NewInGroup {
        id: u32,
    },
    CloseGroup {
        id: u32,
    },
    Toggle {
        id: u32,
    },
    Remove {
        id: u32,
    },
    MoveToSpace {
        ids: Vec<u32>,
        space: u32,
    },
    Move {
        ids: Vec<u32>,
        target: u32,
        after: bool,
        outside: bool,
    },
    Assign {
        ids: Vec<u32>,
        group: Option<u32>,
    },
    Switch {
        id: u32,
    },
}

impl BrowserInner {
    pub(super) fn migrate_collections(&mut self) {
        if let Some(default) = self
            .spaces
            .iter_mut()
            .find(|s| s.id == 0 && s.name == "Personal")
        {
            default.name = "Space".into();
        }
        self.prune_groups();
    }

    pub(super) fn prune_groups(&mut self) {
        self.groups
            .retain(|g| self.tabs.iter().any(|t| t.group == Some(g.id)));
    }

    // Keep range selection and keyboard navigation in visual order.
    pub(super) fn pack_groups(&mut self) {
        let mut ranks = std::collections::HashMap::new();
        for (i, t) in self.tabs.iter().enumerate() {
            ranks.entry(t.group.unwrap_or(t.id)).or_insert(i);
        }
        self.tabs
            .sort_by_key(|t| (!t.pinned, ranks[&t.group.unwrap_or(t.id)]));
    }

    fn switch(&mut self, id: u32) {
        let old = self.space();
        if old == id {
            return;
        }
        if let Some(space) = self.spaces.iter_mut().find(|s| s.id == old) {
            space.last = Some(self.active_id);
        }
        let last = self.spaces.iter().find(|s| s.id == id).and_then(|s| s.last);
        let next = self
            .tabs
            .iter()
            .filter(|t| t.space == id)
            .max_by_key(|t| Some(t.id) == last);
        match next {
            Some(t) => self.activate_tab(t.id),
            None => self.blank(id),
        }
    }

    fn organize(&mut self, action: Organization) -> Result<(), String> {
        use Organization::*;
        let here = self.space();
        let selection = |mut ids: Vec<u32>| -> Result<Vec<u32>, String> {
            if ids.is_empty()
                || ids
                    .iter()
                    .any(|id| !self.tabs.iter().any(|t| t.id == *id && t.space == here))
            {
                return Err("Selection changed".into());
            }
            if let Some(p) = &self.split {
                if ids.contains(&p.first_id) || ids.contains(&p.second_id) {
                    ids.extend([p.first_id, p.second_id]);
                }
            }
            Ok(ids)
        };
        let label = |id, name: String, color: String| -> Result<Collection, String> {
            let name = name.trim();
            if name.is_empty()
                || name.chars().count() > 48
                || color.len() != 7
                || !color.starts_with('#')
                || !color[1..].bytes().all(|b| b.is_ascii_hexdigit())
            {
                return Err("Choose a name and color".into());
            }
            Ok(Collection {
                id,
                name: name.into(),
                color,
                icon: None,
                theme: None,
                collapsed: false,
                last: None,
            })
        };
        let glyph = |icon: Option<String>| {
            icon.filter(|s| {
                !s.trim().is_empty() && s.chars().count() <= 8 && !s.chars().any(char::is_control)
            })
        };
        let appearance = |theme: Option<String>| {
            theme.filter(|v| {
                matches!(v.as_str(), "dark" | "light" | "system")
                    || (v.len() == 7
                        && v.starts_with('#')
                        && v[1..].bytes().all(|b| b.is_ascii_hexdigit()))
            })
        };
        match action {
            CloseTabs { mut ids } => {
                ids.sort_unstable();
                ids.dedup();
                // Validate before mutating and only close explicitly selected panes.
                if ids.is_empty()
                    || ids
                        .iter()
                        .any(|id| !self.tabs.iter().any(|t| t.id == *id && t.space == here))
                {
                    return Err("Selection changed".into());
                }
                for id in ids {
                    self.close_tab(id);
                }
            }
            Pin { ids, pinned } => {
                let ids = selection(ids)?;
                for t in &mut self.tabs {
                    if ids.contains(&t.id) {
                        t.pinned = pinned;
                        if pinned {
                            t.group = None;
                        }
                    }
                }
            }
            Order { id, index } if index < self.spaces.len() => {
                let old = self
                    .spaces
                    .iter()
                    .position(|s| s.id == id)
                    .ok_or("Unknown space")?;
                let item = self.spaces.remove(old);
                self.spaces.insert(index, item);
            }
            Space {
                name,
                color,
                icon,
                theme,
            } => {
                let id = self.next_id;
                let mut space = label(id, name, color)?;
                space.icon = glyph(icon);
                space.theme = appearance(theme);
                self.spaces.push(space);
                self.next_id += 1;
                self.switch(id);
            }
            Switch { id } if self.spaces.iter().any(|s| s.id == id) => self.switch(id),
            Group { ids, name, color } => {
                let ids = selection(ids)?;
                let id = self.next_id;
                self.groups.push(label(id, name, color)?);
                self.next_id += 1;
                for t in &mut self.tabs {
                    if ids.contains(&t.id) {
                        t.pinned = false;
                        t.group = Some(id);
                    }
                }
            }
            MoveToSpace { ids, space }
                if space != here && self.spaces.iter().any(|s| s.id == space) =>
            {
                // A space owns its groups. Move only the chosen tabs and detach
                // their source group and any split that would cross spaces.
                if ids.is_empty()
                    || ids
                        .iter()
                        .any(|id| !self.tabs.iter().any(|t| t.id == *id && t.space == here))
                {
                    return Err("Selection changed".into());
                }
                self.openers.retain(|id| !ids.contains(id));
                if self
                    .split
                    .as_ref()
                    .is_some_and(|s| ids.contains(&s.first_id) || ids.contains(&s.second_id))
                {
                    self.split = None;
                }
                let mut remaining = Vec::new();
                let mut moved = Vec::new();
                for mut tab in self.tabs.drain(..) {
                    if ids.contains(&tab.id) {
                        tab.space = space;
                        tab.group = None;
                        moved.push(tab);
                    } else {
                        remaining.push(tab);
                    }
                }
                let next = remaining
                    .iter()
                    .rev()
                    .find(|t| t.space == here)
                    .map(|t| t.id);
                remaining.extend(moved);
                self.tabs = remaining;
                self.spaces.iter_mut().find(|s| s.id == space).unwrap().last = ids.first().copied();
                if ids.contains(&self.active_id) {
                    match next {
                        Some(id) => self.activate_tab(id),
                        None => self.blank(here),
                    }
                }
            }
            Move {
                ids,
                target,
                after,
                outside,
            } => {
                let ids = selection(ids)?;
                // A split occupies a single slot, even when the two tabs were
                // originally opened at different points in the strip.
                let anchors = selection(vec![target])?;
                if !outside && anchors.iter().any(|id| ids.contains(id)) {
                    return Ok(());
                }
                let anchor = self.tabs.iter().find(|t| anchors.contains(&t.id)).unwrap();
                let target_group = anchor.group;
                let group = if outside { None } else { target_group };
                let at_anchor = |t: &TabState| {
                    if outside && target_group.is_some() {
                        t.group == target_group
                    } else {
                        t.id == anchor.id
                    }
                };
                let boundary = if after {
                    self.tabs.iter().rposition(at_anchor).unwrap() + 1
                } else {
                    self.tabs.iter().position(at_anchor).unwrap()
                };
                let index = self.tabs[..boundary]
                    .iter()
                    .filter(|t| !ids.contains(&t.id))
                    .count();
                let (mut moved, mut remaining): (Vec<_>, Vec<_>) =
                    self.tabs.drain(..).partition(|t| ids.contains(&t.id));
                for tab in &mut moved {
                    if group.is_some() {
                        tab.pinned = false;
                    }
                    tab.group = group;
                }
                remaining.splice(index..index, moved);
                self.tabs = remaining;
            }
            Assign { ids, group }
                if group.is_none()
                    || self
                        .tabs
                        .iter()
                        .any(|t| t.space == here && t.group == group) =>
            {
                let ids = selection(ids)?;
                if group.is_some() {
                    // Anchor the destination at its original position. Packing then
                    // appends incoming members in the order they had in the strip.
                    self.tabs
                        .sort_by_key(|t| t.group != group && ids.contains(&t.id));
                }
                for t in &mut self.tabs {
                    if ids.contains(&t.id) {
                        if group.is_some() {
                            t.pinned = false;
                        }
                        t.group = group;
                    }
                }
            }
            NewInGroup { id }
                if self
                    .tabs
                    .iter()
                    .any(|t| t.space == here && t.group == Some(id)) =>
            {
                self.add_tab("New Tab".into(), String::new());
                self.tabs.last_mut().unwrap().group = Some(id);
                self.activate_tab(self.active_id);
            }
            CloseGroup { id }
                if self
                    .tabs
                    .iter()
                    .any(|t| t.space == here && t.group == Some(id)) =>
            {
                let members: Vec<_> = self
                    .tabs
                    .iter()
                    .filter(|t| t.group == Some(id) && t.space == here)
                    .map(|t| t.id)
                    .collect();
                for tab in members {
                    self.close_tab(tab);
                }
            }
            Toggle { id } => {
                let g = self
                    .groups
                    .iter_mut()
                    .find(|g| g.id == id)
                    .ok_or("Unknown group")?;
                g.collapsed = !g.collapsed;
            }
            Rename {
                id,
                name,
                color,
                icon,
                theme,
            } => {
                let new = label(id, name, color)?;
                let current = self
                    .groups
                    .iter_mut()
                    .chain(&mut self.spaces)
                    .find(|g| g.id == id)
                    .ok_or("Unknown collection")?;
                current.icon = glyph(icon);
                current.theme = appearance(theme);
                current.name = new.name;
                current.color = new.color;
            }
            Remove { id } if self.groups.iter().any(|g| g.id == id) => {
                for t in &mut self.tabs {
                    if t.group == Some(id) {
                        t.group = None;
                    }
                }
            }
            Remove { id } if self.spaces.len() > 1 && self.spaces.iter().any(|s| s.id == id) => {
                let index = self.spaces.iter().position(|s| s.id == id).unwrap();
                self.spaces.remove(index);
                if here == id {
                    self.switch(self.spaces[index.saturating_sub(1)].id);
                }
                self.tabs.retain(|tab| tab.space != id);
            }
            _ => return Err("Invalid group or space".into()),
        }
        self.prune_groups();
        self.pack_groups();
        Ok(())
    }
}

pub fn organize(app: &AppHandle, action: Organization) -> Result<BrowserState, String> {
    if let Organization::CloseTabs { ids } = &action {
        let current = snapshot(app)?;
        if current.can_return
            && ids.len() == current.tabs.len()
            && current.tabs.iter().all(|t| ids.contains(&t.id))
        {
            return super::super::tabs::switch_session(app, true);
        }
    }
    let closed = with_browser_store(app, |store| {
        let mut closed = Vec::new();
        match &action {
            Organization::Remove { id } => {
                closed.extend(store.tabs.iter().filter(|t| t.space == *id).map(|t| t.id))
            }
            Organization::CloseTabs { ids } => closed.extend(ids.iter().copied()),
            Organization::CloseGroup { id } => closed.extend(
                store
                    .tabs
                    .iter()
                    .filter(|t| t.space == store.space() && t.group == Some(*id))
                    .map(|t| t.id),
            ),
            _ => {}
        }
        store.organize(action).map(|_| closed)
    })??;
    for id in closed {
        super::super::webviews::close_webview(app, id)?;
    }
    super::super::webviews::sync_visible(app)?;
    let next = snapshot(app)?;
    emit(app, &next);
    Ok(next)
}

#[cfg(test)]
mod tests {
    use super::{Organization::*, *};
    #[test]
    fn moving_tabs_keeps_the_source_usable_and_selects_the_arrival() {
        let mut b = BrowserInner::initial();
        let a = b.active_id;
        b.organize(Space {
            name: "Work".into(),
            color: "#123456".into(),
            icon: None,
            theme: None,
        })
        .unwrap();
        let destination = b.space();
        b.organize(Switch { id: 0 }).unwrap();
        let other = b.add_tab("B".into(), String::new());
        assert!(b.split_tabs(a, other));
        assert!(
            b.organize(MoveToSpace {
                ids: vec![a],
                space: 999
            })
            .is_err()
        );
        b.organize(MoveToSpace {
            ids: vec![other],
            space: destination,
        })
        .unwrap();
        assert_eq!(b.active_id, a);
        assert!(b.split.is_none());
        b.organize(MoveToSpace {
            ids: vec![a],
            space: destination,
        })
        .unwrap();
        assert_eq!(b.space(), 0);
        assert_ne!(b.active_id, a);
        b.organize(Switch { id: destination }).unwrap();
        assert_eq!(b.active_id, a);
    }
    #[test]
    fn bulk_close_is_atomic_and_keeps_unselected_panes() {
        let mut b = BrowserInner::initial();
        let first = b.active_id;
        let a = b.add_tab("A".into(), String::new());
        let c = b.add_tab("C".into(), String::new());
        assert!(b.split_tabs(a, c));
        assert!(b.organize(CloseTabs { ids: vec![a, 9999] }).is_err());
        assert_eq!(b.tabs.len(), 3);
        b.organize(CloseTabs {
            ids: vec![a, first],
        })
        .unwrap();
        assert_eq!(b.tabs.len(), 1);
        assert_eq!(b.active_id, c);
        assert!(b.split.is_none());
        b.organize(CloseTabs { ids: vec![c] }).unwrap();
        assert_eq!(b.tabs.len(), 1);
        assert_ne!(b.active_id, c);
    }
    #[test]
    fn pins_pack_and_follow_split() {
        let mut b = BrowserInner::initial();
        let a = b.add_tab("A".into(), String::new());
        let c = b.add_tab("C".into(), String::new());
        assert!(b.split_tabs(a, c));
        b.organize(Pin {
            ids: vec![c],
            pinned: true,
        })
        .unwrap();
        assert_eq!(b.tabs[0].id, a);
        assert!(b.tabs[1].pinned);
        b.organize(Pin {
            ids: vec![a],
            pinned: false,
        })
        .unwrap();
        assert!(b.tabs.iter().all(|t| !t.pinned));
    }
    #[test]
    fn space_order_and_icons_survive_restore() {
        let mut b = BrowserInner::initial();
        b.organize(Space {
            name: "Work".into(),
            color: "#112233".into(),
            icon: Some("W".into()),
            theme: Some("dark".into()),
        })
        .unwrap();
        let id = b.space();
        let selected = b.active_id;
        b.organize(Order { id, index: 0 }).unwrap();
        assert!(b.organize(Order { id, index: 2 }).is_err());
        let restored: BrowserInner =
            serde_json::from_slice(&serde_json::to_vec(&b).unwrap()).unwrap();
        assert_eq!(restored.spaces[0].id, id);
        assert_eq!(restored.spaces[0].icon.as_deref(), Some("W"));
        assert_eq!(restored.active_id, selected);
        assert_eq!(restored.space(), id);
        assert_eq!(restored.spaces[0].theme.as_deref(), Some("dark"));
        b.blank(id);
        assert!(b.split_tabs(selected, b.active_id));
        b.organize(Remove { id }).unwrap();
        assert!(b.is_valid() && b.split.is_none());
        assert_eq!(b.tabs.len(), 1);
        assert_eq!(b.active_id, 1);
    }

    #[test]
    fn groups_pack_persist_and_disband() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.blank(0);
        b.organize(Group {
            ids: vec![3, 1],
            name: "Docs".into(),
            color: "#abcdef".into(),
        })
        .unwrap();
        assert_eq!(
            b.tabs.iter().map(|t| t.id).collect::<Vec<_>>(),
            vec![1, 3, 2]
        );
        let id = b.groups[0].id;
        b.organize(Toggle { id }).unwrap();
        let mut b: BrowserInner = serde_json::from_slice(&serde_json::to_vec(&b).unwrap()).unwrap();
        assert!(b.groups[0].collapsed);
        b.organize(Remove { id }).unwrap();
        assert!(b.groups.is_empty() && b.tabs.iter().all(|t| t.group.is_none()));
    }
    #[test]
    fn drops_use_the_requested_side_and_keep_selection_order() {
        let mut b = BrowserInner::initial();
        for _ in 0..4 {
            b.blank(0);
        }
        let order = |b: &BrowserInner| b.tabs.iter().map(|t| t.id).collect::<Vec<_>>();
        b.organize(Move {
            ids: vec![3, 1],
            target: 5,
            after: false,
            outside: false,
        })
        .unwrap();
        assert_eq!(order(&b), vec![2, 4, 1, 3, 5]);
        b.organize(Move {
            ids: vec![5],
            target: 2,
            after: true,
            outside: false,
        })
        .unwrap();
        assert_eq!(order(&b), vec![2, 5, 4, 1, 3]);
        assert!(
            b.organize(Move {
                ids: vec![2],
                target: 99,
                after: true,
                outside: false
            })
            .is_err()
        );
        assert_eq!(b.active_id, 5);
    }

    #[test]
    fn split_drop_enters_and_leaves_group_as_one_unit() {
        let mut b = BrowserInner::initial();
        for _ in 0..3 {
            b.blank(0);
        }
        b.organize(Group {
            ids: vec![2, 3],
            name: "Docs".into(),
            color: "#123abc".into(),
        })
        .unwrap();
        assert!(b.split_tabs(1, 4));
        for outside in [false, true] {
            b.organize(Move {
                ids: vec![4],
                target: 2,
                after: true,
                outside,
            })
            .unwrap();
            assert_eq!(
                b.tabs.iter().map(|t| t.id).collect::<Vec<_>>(),
                if outside {
                    vec![2, 3, 1, 4]
                } else {
                    vec![2, 1, 4, 3]
                }
            );
            assert!(
                b.tabs
                    .iter()
                    .filter(|t| t.id == 1 || t.id == 4)
                    .all(|t| t.group.is_none() == outside)
            );
            assert!(b.split.is_some() && b.is_valid());
        }
    }

    #[test]
    fn first_group_member_can_drop_outside_its_own_group() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.organize(Group {
            ids: vec![1, 2],
            name: "Work".into(),
            color: "#123456".into(),
        })
        .unwrap();
        b.organize(Move {
            ids: vec![1],
            target: 1,
            after: true,
            outside: true,
        })
        .unwrap();
        assert_eq!(b.tabs[1].id, 1);
        assert!(b.tabs[1].group.is_none());
    }
    #[test]
    fn dropping_an_earlier_tab_preserves_the_destination_position() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.blank(0);
        b.organize(Group {
            ids: vec![3],
            name: "Docs".into(),
            color: "#abcdef".into(),
        })
        .unwrap();
        let id = b.groups[0].id;
        b.organize(Assign {
            ids: vec![1],
            group: Some(id),
        })
        .unwrap();
        assert_eq!(
            b.tabs.iter().map(|t| t.id).collect::<Vec<_>>(),
            vec![2, 3, 1]
        );
    }

    #[test]
    fn group_drop_add_and_close_keep_split_tabs_together() {
        let mut b = BrowserInner::initial();
        b.organize(Group {
            ids: vec![1],
            name: "Work".into(),
            color: "#123456".into(),
        })
        .unwrap();
        let id = b.groups[0].id;
        b.organize(Toggle { id }).unwrap();
        b.blank(0);
        b.blank(0);
        assert!(b.split_tabs(3, 4));
        b.organize(Assign {
            ids: vec![3],
            group: Some(id),
        })
        .unwrap();
        assert!(b.groups[0].collapsed);
        assert!(b.tabs.iter().all(|t| t.group == Some(id)));
        b.organize(NewInGroup { id }).unwrap();
        assert!(!b.groups[0].collapsed);
        assert_eq!(b.tabs.last().unwrap().group, Some(id));
        assert_eq!(b.tabs.last().unwrap().id, b.active_id);
        b.organize(CloseGroup { id }).unwrap();
        assert!(b.is_valid() && b.groups.is_empty() && b.tabs.len() == 1);
        assert!(b.tabs[0].group.is_none());
        assert!(b.organize(NewInGroup { id }).is_err());
    }

    #[test]
    fn closing_last_tab_keeps_space() {
        let mut b = BrowserInner::initial();
        let home = b.active_id;
        b.organize(Space {
            name: "Work".into(),
            color: "#abcdef".into(),
            theme: None,
            icon: None,
        })
        .unwrap();
        let id = b.space();
        let first = b.active_id;
        b.blank(id);
        assert!(b.split_tabs(first, b.active_id));
        b.close_tab(first);
        b.close_tab(b.active_id);
        assert_eq!(b.space(), id);
        b.organize(Switch { id: 0 }).unwrap();
        assert_eq!(home, b.active_id);
        b.organize(Remove { id }).unwrap();
        assert!(b.is_valid());
        assert_eq!(b.tabs.len(), 1);
        assert!(b.organize(Remove { id: 0 }).is_err());
    }
    #[test]
    fn legacy_session_has_default_space() {
        let b: BrowserInner = serde_json::from_str(
            r#"{"tabs":[{"id":1,"title":"New","url":""}],"active_id":1,"next_id":2}"#,
        )
        .unwrap();
        assert_eq!(b.space(), b.spaces[0].id);
        assert_eq!(b.spaces[0].name, "Space");
        let mut b = b;
        b.spaces[0].name = "Personal".into();
        b.migrate_collections();
        assert_eq!(b.spaces[0].name, "Space");
        b.spaces[0].name = "Research".into();
        b.migrate_collections();
        assert_eq!(b.spaces[0].name, "Research");
    }
}
