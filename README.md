# Student CRUD Web Application

Simple student information CRUD app built with Angular, Node.js, Express, and Neo4j.

## Neo4j Setup

Install and start Neo4j, then create a `.env` file inside `backend/`:

```env
PORT=5000
NEO4J_URI=neo4j://127.0.0.1:7687
NEO4J_USER=neo4j
# Add your Neo4j password here
NEO4J_PASSWORD=
NEO4J_DATABASE=neo4j
CORS_ORIGIN=http://localhost:4200,http://127.0.0.1:4200
```

The backend creates a unique constraint on `Student.studentId` automatically.

## Run

Install and start the backend:

```bash
cd backend
npm install
npm start
```

Start the Angular frontend in another terminal:

```bash
cd frontend
npm install
npm start
```

Open `http://localhost:4200`.

## API

- `GET /api/health`
- `GET /api/students`
- `GET /api/students/:studentId`
- `POST /api/students`
- `PUT /api/students/:studentId`
- `DELETE /api/students/:studentId`
