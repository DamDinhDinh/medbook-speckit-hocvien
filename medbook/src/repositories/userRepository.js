const { query } = require("../db/pool");

const publicUserColumns = `id, name, email, role, patient_id as "patientId"`;

async function listDemoUsers() {
  return query(`select ${publicUserColumns} from users order by role, name`);
}

async function findPublicById(id) {
  const rows = await query(`select ${publicUserColumns} from users where id = $1`, [id]);
  return rows[0] || null;
}

async function findForLoginByEmail(email) {
  const rows = await query(
    `select ${publicUserColumns}, demo_password from users where lower(email) = $1`,
    [email],
  );
  return rows[0] || null;
}

async function findByPatientId(patientId, client = null) {
  const sql = `select ${publicUserColumns} from users where patient_id = $1 limit 1`;
  const rows = client ? (await client.query(sql, [patientId])).rows : await query(sql, [patientId]);
  return rows[0] || null;
}

async function listStaffIds(client = null) {
  const sql = "select id from users where role = 'staff' order by id";
  const rows = client ? (await client.query(sql)).rows : await query(sql);
  return rows.map((row) => row.id);
}

async function patientExists(patientId, client = null) {
  const sql = "select 1 from patients where id = $1";
  const rows = client ? (await client.query(sql, [patientId])).rows : await query(sql, [patientId]);
  return rows.length > 0;
}

module.exports = {
  listDemoUsers,
  findPublicById,
  findForLoginByEmail,
  findByPatientId,
  listStaffIds,
  patientExists,
};
