require('dotenv').config({ quiet: true });

const cors = require('cors');
const express = require('express');
const neo4j = require('neo4j-driver');

const app = express();
const port = Number(process.env.PORT || 5000);
const neo4jUri = process.env.NEO4J_URI || 'neo4j://127.0.0.1:7687';
const neo4jUser = process.env.NEO4J_USER || 'neo4j';
const neo4jPassword = process.env.NEO4J_PASSWORD || 'password';
const neo4jDatabase = process.env.NEO4J_DATABASE || 'neo4j';

const driver = neo4j.driver(neo4jUri, neo4j.auth.basic(neo4jUser, neo4jPassword));

const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:4200,http://127.0.0.1:4200')
  .split(',')
  .map((origin) => origin.trim());

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }

      return callback(new Error('Not allowed by CORS'));
    },
  })
);
app.use(express.json());

function getSession() {
  return driver.session({ database: neo4jDatabase });
}

function studentFromNode(node) {
  const student = node.properties;

  return {
    studentId: student.studentId,
    firstName: student.firstName,
    lastName: student.lastName,
    email: student.email,
    phone: student.phone,
    department: student.department,
    semester: neo4j.isInt(student.semester) ? student.semester.toNumber() : student.semester,
    createdAt: student.createdAt,
    updatedAt: student.updatedAt,
  };
}

function validateStudent(body) {
  const required = ['studentId', 'firstName', 'lastName', 'email', 'department', 'semester'];
  const missing = required.filter((field) => body[field] === undefined || body[field] === '');

  if (missing.length > 0) {
    return `${missing.join(', ')} ${missing.length === 1 ? 'is' : 'are'} required`;
  }

  const semester = Number(body.semester);
  if (!Number.isInteger(semester) || semester < 1) {
    return 'semester must be a positive number';
  }

  return null;
}

async function runQuery(query, params = {}) {
  const session = getSession();

  try {
    return await session.run(query, params);
  } finally {
    await session.close();
  }
}

async function initDatabase() {
  await driver.verifyConnectivity();
  await runQuery(
    'CREATE CONSTRAINT student_id_unique IF NOT EXISTS FOR (student:Student) REQUIRE student.studentId IS UNIQUE'
  );
}

app.get('/api/health', async (_req, res) => {
  try {
    await runQuery('RETURN 1 AS ok');
    res.json({ status: 'ok', database: neo4jDatabase });
  } catch (error) {
    res.status(503).json({ status: 'error', message: error.message });
  }
});

app.get('/api/students', async (_req, res) => {
  try {
    const result = await runQuery(
      'MATCH (student:Student) RETURN student ORDER BY student.studentId'
    );
    res.json(result.records.map((record) => studentFromNode(record.get('student'))));
  } catch (error) {
    res.status(500).json({ message: 'Failed to fetch students', error: error.message });
  }
});

app.get('/api/students/:studentId', async (req, res) => {
  try {
    const result = await runQuery(
      'MATCH (student:Student { studentId: $studentId }) RETURN student',
      { studentId: req.params.studentId }
    );

    if (result.records.length === 0) {
      return res.status(404).json({ message: 'Student not found' });
    }

    return res.json(studentFromNode(result.records[0].get('student')));
  } catch (error) {
    return res.status(500).json({ message: 'Failed to fetch student', error: error.message });
  }
});

app.post('/api/students', async (req, res) => {
  const errorMessage = validateStudent(req.body);
  if (errorMessage) {
    return res.status(400).json({ message: errorMessage });
  }

  const now = new Date().toISOString();
  const student = {
    studentId: req.body.studentId,
    firstName: req.body.firstName,
    lastName: req.body.lastName,
    email: req.body.email,
    phone: req.body.phone || '',
    department: req.body.department,
    semester: Number(req.body.semester),
    createdAt: now,
    updatedAt: now,
  };

  try {
    const result = await runQuery(
      `CREATE (student:Student {
        studentId: $studentId,
        firstName: $firstName,
        lastName: $lastName,
        email: $email,
        phone: $phone,
        department: $department,
        semester: $semester,
        createdAt: $createdAt,
        updatedAt: $updatedAt
      })
      RETURN student`,
      student
    );

    return res.status(201).json(studentFromNode(result.records[0].get('student')));
  } catch (error) {
    if (error.code === 'Neo.ClientError.Schema.ConstraintValidationFailed') {
      return res.status(409).json({ message: 'Student with this ID already exists' });
    }

    return res.status(500).json({ message: 'Failed to create student', error: error.message });
  }
});

app.put('/api/students/:studentId', async (req, res) => {
  const body = { ...req.body, studentId: req.params.studentId };
  const errorMessage = validateStudent(body);
  if (errorMessage) {
    return res.status(400).json({ message: errorMessage });
  }

  const params = {
    studentId: req.params.studentId,
    firstName: body.firstName,
    lastName: body.lastName,
    email: body.email,
    phone: body.phone || '',
    department: body.department,
    semester: Number(body.semester),
    updatedAt: new Date().toISOString(),
  };

  try {
    const result = await runQuery(
      `MATCH (student:Student { studentId: $studentId })
      SET student.firstName = $firstName,
          student.lastName = $lastName,
          student.email = $email,
          student.phone = $phone,
          student.department = $department,
          student.semester = $semester,
          student.updatedAt = $updatedAt
      RETURN student`,
      params
    );

    if (result.records.length === 0) {
      return res.status(404).json({ message: 'Student not found' });
    }

    return res.json(studentFromNode(result.records[0].get('student')));
  } catch (error) {
    return res.status(500).json({ message: 'Failed to update student', error: error.message });
  }
});

app.delete('/api/students/:studentId', async (req, res) => {
  try {
    const result = await runQuery(
      `MATCH (student:Student { studentId: $studentId })
      DELETE student`,
      { studentId: req.params.studentId }
    );

    const deletedCount = result.summary.counters.updates().nodesDeleted;
    if (deletedCount === 0) {
      return res.status(404).json({ message: 'Student not found' });
    }

    return res.status(204).send();
  } catch (error) {
    return res.status(500).json({ message: 'Failed to delete student', error: error.message });
  }
});

initDatabase()
  .then(() => {
    app.listen(port, () => {
      console.log(`Student API running on http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error('Could not connect to Neo4j:', error.message);
    process.exit(1);
  });

process.on('SIGINT', async () => {
  await driver.close();
  process.exit(0);
});
