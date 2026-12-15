//! outbox: events stored in the service's own database until a relay
//! publishes them. Knows rows and text, not event types and not brokers.
use sqlx::PgConnection;

pub struct NewEvent<'a> {
    pub event_id: &'a str,
    pub topic: &'a str,
    pub payload: &'a str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Pending {
    pub id: i64,
    pub event_id: String,
    pub topic: String,
    pub payload: String,
}

/// Writes one row through the caller's connection, so it is part of the
/// caller's transaction.
pub async fn append(conn: &mut PgConnection, event: &NewEvent<'_>) -> Result<(), sqlx::Error> {
    sqlx::query("INSERT INTO outbox (event_id, topic, payload) VALUES ($1, $2, $3)")
        .bind(event.event_id)
        .bind(event.topic)
        .bind(event.payload)
        .execute(&mut *conn)
        .await
        .map(|_| ())
}

/// Rows not yet marked as sent, oldest first.
pub async fn fetch_unsent(conn: &mut PgConnection, limit: i64) -> Result<Vec<Pending>, sqlx::Error> {
    let rows: Vec<(i64, String, String, String)> = sqlx::query_as("SELECT id, event_id, topic, payload FROM outbox WHERE sent_at IS NULL ORDER BY id LIMIT $1")
        .bind(limit)
        .fetch_all(&mut *conn)
        .await?;
    Ok(rows.into_iter().map(|(id, event_id, topic, payload)| Pending { id, event_id, topic, payload }).collect())
}

pub async fn mark_sent(conn: &mut PgConnection, id: i64) -> Result<(), sqlx::Error> {
    sqlx::query("UPDATE outbox SET sent_at = now() WHERE id = $1").bind(id).execute(&mut *conn).await.map(|_| ())
}

/// (rows waiting, rows sent)
pub async fn counts(conn: &mut PgConnection) -> Result<(i64, i64), sqlx::Error> {
    sqlx::query_as("SELECT COUNT(*) FILTER (WHERE sent_at IS NULL), COUNT(*) FILTER (WHERE sent_at IS NOT NULL) FROM outbox")
        .fetch_one(&mut *conn)
        .await
}
