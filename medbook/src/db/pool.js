const { Pool } = require("pg");
const policy = require("../config/reschedulePolicy");

const DATABASE_URL =
  process.env.DATABASE_URL || "postgres://medbook:medbook@localhost:55432/medbook";

// Truy vấn ghép đọc ngưỡng này bằng current_setting() (RS-BR-04).
const pool = new Pool({
  connectionString: DATABASE_URL,
  options: `-c medbook.reschedule_notice_minutes=${policy.RESCHEDULE_MIN_NOTICE_MINUTES}`,
});

async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}

async function waitForDatabase() {
  for (let attempt = 1; attempt <= 30; attempt += 1) {
    try {
      await pool.query("select 1");
      return;
    } catch (error) {
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
  throw new Error("Không kết nối được PostgreSQL");
}

function getClient() {
  return pool.connect();
}

module.exports = { pool, query, waitForDatabase, getClient };
