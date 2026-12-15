//! The provider's wire format, as its API documents it. These names
//! (`amount_minor`, `reference`) are the provider's, not the domain's.
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize)]
pub(crate) struct ChargeBody<'a> {
    pub amount_minor: i64,
    pub currency: &'a str,
    pub reference: String,
}

#[derive(Debug, Deserialize)]
pub(crate) struct ChargeOk {
    pub id: String,
    pub status: String,
}

#[derive(Debug, Deserialize)]
pub(crate) struct ErrBody {
    pub error: ErrDetail,
}

#[derive(Debug, Deserialize)]
pub(crate) struct ErrDetail {
    pub code: String,
    pub message: String,
}
