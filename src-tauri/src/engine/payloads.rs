use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct NavigatedPayload {
    pub id: u32,
    pub url: String,
}

#[derive(Clone, Serialize)]
pub struct TitlePayload {
    pub id: u32,
    pub title: String,
}

#[derive(Clone, Serialize)]
pub struct OpenTabPayload {
    pub url: String,
}
