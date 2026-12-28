use super::*;

#[derive(Clone, Serialize, Deserialize)]
pub struct Collection {
    pub id: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(super) parent: Option<u32>,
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
        parent: None,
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
        parent: Option<u32>,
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
        parent: Option<u32>,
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
        if !self.valid_hierarchy() {
            for group in &mut self.groups {
                group.parent = None;
            }
        }
        self.prune_groups();
    }

    // One level keeps both the icon rail and the horizontal strip usable.
    pub(super) fn valid_hierarchy(&self) -> bool {
        use std::collections::HashMap;
        let parents: HashMap<_, _> = self.groups.iter().map(|g| (g.id, g.parent)).collect();
        if self.spaces.iter().any(|s| s.parent.is_some())
            || self
                .groups
                .iter()
                .any(|g| g.parent.is_some_and(|p| parents.get(&p) != Some(&None)))
        {
            return false;
        }
        let mut spaces = HashMap::new();
        self.tabs.iter().all(|t| {
            t.group.is_none_or(|id| {
                let root = parents.get(&id).copied().flatten().unwrap_or(id);
                spaces
                    .insert(root, t.space)
                    .is_none_or(|other| other == t.space)
            })
        })
    }

    fn members_of(&self, id: u32) -> std::collections::HashSet<u32> {
        std::iter::once(id)
            .chain(
                self.groups
                    .iter()
                    .filter(|g| g.parent == Some(id))
                    .map(|g| g.id),
            )
            .collect()
    }

    fn local_group(&self, id: u32) -> bool {
        let members = self.members_of(id);
        let space = self.space();
        self.groups.iter().any(|g| g.id == id)
            && self
                .tabs
                .iter()
                .any(|t| t.space == space && t.group.is_some_and(|g| members.contains(&g)))
    }

    fn check_parent(&self, parent: Option<u32>, id: u32) -> Result<(), String> {
        if let Some(p) = parent {
            if p == id
                || !self.local_group(p)
                || !self.groups.iter().any(|g| g.id == p && g.parent.is_none())
                || self.groups.iter().any(|g| g.parent == Some(id))
            {
                return Err("Choose a top-level group in this space.".into());
            }
        }
        Ok(())
    }

    pub(super) fn prune_groups(&mut self) {
        if self.groups.is_empty() {
            return;
        }
        let mut used: std::collections::HashSet<_> =
            self.tabs.iter().filter_map(|t| t.group).collect();
        for g in &self.groups {
            if used.contains(&g.id) {
                if let Some(p) = g.parent {
                    used.insert(p);
                }
            }
        }
        self.groups.retain(|g| used.contains(&g.id));
    }

    // Rank a family by its first tab, then keep each subgroup contiguous.
    pub(super) fn pack_groups(&mut self) {
        use std::collections::HashMap;
        if self.groups.is_empty() {
            self.tabs.sort_by_key(|t| !t.pinned);
            return;
        }
        let parents: HashMap<_, _> = self
            .groups
            .iter()
            .filter_map(|g| Some((g.id, g.parent?)))
            .collect();
        let mut ranks = HashMap::new();
        for (i, t) in self.tabs.iter().enumerate() {
            let group = t.group.unwrap_or(t.id);
            ranks
                .entry(*parents.get(&group).unwrap_or(&group))
                .or_insert(i);
            ranks.entry(group).or_insert(i);
            if !parents.contains_key(&group) {
                ranks.insert(t.id, i);
            }
        }
        self.tabs.sort_by_key(|t| {
            let group = t.group.unwrap_or(t.id);
            let (root, unit) = parents.get(&group).map_or((group, t.id), |p| (*p, group));
            (!t.pinned, ranks[&root], ranks[&unit])
        });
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
                parent: None,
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
                if let Some(image) = s.strip_prefix("data:image/png;base64,") {
                    use base64::{Engine, engine::general_purpose::STANDARD};
                    return image.len() <= 32768
                        && STANDARD.decode(image).is_ok_and(|png| {
                            png.starts_with(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0@\0\0\0@")
                        });
                }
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
            Group {
                ids,
                name,
                color,
                parent,
            } => {
                let ids = selection(ids)?;
                let id = self.next_id;
                self.check_parent(parent, id)?;
                let mut group = label(id, name, color)?;
                group.parent = parent;
                self.groups.push(group);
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
                let pin_at_target = anchor.pinned && !outside;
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
                    if pin_at_target {
                        tab.pinned = true;
                    } else if group.is_some() {
                        tab.pinned = false;
                    }
                    tab.group = group;
                }
                remaining.splice(index..index, moved);
                self.tabs = remaining;
            }
            Assign { ids, group }
                if group.is_none() || group.is_some_and(|id| self.local_group(id)) =>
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
            NewInGroup { id } if self.local_group(id) => {
                self.add_tab("New Tab".into(), String::new());
                self.tabs.last_mut().unwrap().group = Some(id);
                self.activate_tab(self.active_id);
            }
            CloseGroup { id } if self.local_group(id) => {
                let family = self.members_of(id);
                let members: Vec<_> = self
                    .tabs
                    .iter()
                    .filter(|t| t.group.is_some_and(|g| family.contains(&g)) && t.space == here)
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
                parent,
                id,
                name,
                color,
                icon,
                theme,
            } => {
                if parent.is_some() && !self.local_group(id) {
                    return Err("Unknown group".into());
                }
                self.check_parent(parent, id)?;
                let new = label(id, name, color)?;
                let current = self
                    .groups
                    .iter_mut()
                    .chain(&mut self.spaces)
                    .find(|g| g.id == id)
                    .ok_or("Unknown collection")?;
                current.parent = parent;
                current.icon = glyph(icon);
                current.theme = appearance(theme);
                current.name = new.name;
                current.color = new.color;
            }
            Remove { id } if self.local_group(id) => {
                let parent = self
                    .groups
                    .iter()
                    .find(|g| g.id == id)
                    .and_then(|g| g.parent);
                for g in &mut self.groups {
                    if g.parent == Some(id) {
                        g.parent = None;
                    }
                }
                for t in &mut self.tabs {
                    if t.group == Some(id) {
                        t.group = parent;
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
    fn dropping_on_a_pin_pins_and_orders_the_tab() {
        let mut b = BrowserInner::initial();
        let anchor = b.active_id;
        let moved = b.add_tab("A".into(), String::new());
        b.organize(Pin {
            ids: vec![anchor],
            pinned: true,
        })
        .unwrap();
        b.organize(Move {
            ids: vec![moved],
            target: anchor,
            after: false,
            outside: false,
        })
        .unwrap();
        assert_eq!(b.tabs[0].id, moved);
        assert!(b.tabs[0].pinned);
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
    fn space_image_icons_are_bounded() {
        use base64::{Engine, engine::general_purpose::STANDARD};
        let header = STANDARD.encode(b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR\0\0\0@\0\0\0@");
        for (image, accepted) in [
            (header, true),
            ("bad".into(), false),
            ("A".repeat(33000), false),
        ] {
            let mut browser = BrowserInner::initial();
            browser
                .organize(Space {
                    name: "Work".into(),
                    color: "#112233".into(),
                    icon: Some(format!("data:image/png;base64,{image}")),
                    theme: None,
                })
                .unwrap();
            assert_eq!(browser.spaces.last().unwrap().icon.is_some(), accepted);
        }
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
    fn subgroups_survive_restore_and_deleting_the_last_direct_member() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.blank(0);
        let group = |id, parent| Group {
            ids: vec![id],
            parent,
            name: "Work".into(),
            color: "#123456".into(),
        };
        b.organize(group(1, None)).unwrap();
        let root = b.groups[0].id;
        b.organize(group(3, Some(root))).unwrap();
        let child = b.groups[1].id;
        assert_eq!(
            b.tabs.iter().map(|t| t.id).collect::<Vec<_>>(),
            vec![1, 3, 2]
        );
        assert!(b.organize(group(2, Some(child))).is_err());
        b.close_tab(1);
        let raw = portable_session(serde_json::to_value(&b).unwrap()).unwrap();
        let mut b: BrowserInner = serde_json::from_value(raw).unwrap();
        b.migrate_collections();
        assert_eq!(b.groups[1].parent, Some(root));
        b.organize(Toggle { id: root }).unwrap();
        b.activate_tab(3);
        assert!(!b.groups[0].collapsed);
        b.organize(NewInGroup { id: root }).unwrap();
        b.organize(CloseGroup { id: root }).unwrap();
        assert!(b.groups.is_empty() && b.tabs.len() == 1 && b.tabs[0].id == 2);
    }

    #[test]
    fn groups_pack_persist_and_disband() {
        let mut b = BrowserInner::initial();
        b.blank(0);
        b.blank(0);
        b.organize(Group {
            parent: None,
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
            parent: None,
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
            parent: None,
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
            parent: None,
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
            parent: None,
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
