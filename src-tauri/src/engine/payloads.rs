use serde::Serialize;

#[derive(Clone, Serialize)]
pub struct OpenTabPayload {
    pub url: String,
}
