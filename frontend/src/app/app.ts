import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';

interface Student {
  studentId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  department: string;
  semester: number | string;
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = 'http://localhost:5000/api/students';

  students: Student[] = [];
  form: Student = this.emptyForm();
  editingId = '';
  loading = false;
  saving = false;
  message = '';
  error = '';

  ngOnInit(): void {
    this.loadStudents();
  }

  loadStudents(): void {
    this.loading = true;
    this.error = '';

    this.http.get<Student[]>(this.apiUrl).subscribe({
      next: (students) => {
        this.students = students;
        this.loading = false;
      },
      error: () => {
        this.error = 'Unable to load students. Check that the backend and Neo4j are running.';
        this.loading = false;
      },
    });
  }

  saveStudent(): void {
    this.saving = true;
    this.error = '';
    this.message = '';

    const payload = {
      ...this.form,
      semester: Number(this.form.semester),
    };

    const request = this.editingId
      ? this.http.put<Student>(`${this.apiUrl}/${this.editingId}`, payload)
      : this.http.post<Student>(this.apiUrl, payload);

    request.subscribe({
      next: () => {
        this.message = this.editingId ? 'Student updated successfully.' : 'Student added successfully.';
        this.resetForm();
        this.loadStudents();
        this.saving = false;
      },
      error: (response) => {
        this.error = response.error?.message || 'Unable to save student.';
        this.saving = false;
      },
    });
  }

  editStudent(student: Student): void {
    this.editingId = student.studentId;
    this.form = { ...student };
    this.message = '';
    this.error = '';
  }

  deleteStudent(studentId: string): void {
    if (!confirm('Delete this student record?')) {
      return;
    }

    this.http.delete(`${this.apiUrl}/${studentId}`).subscribe({
      next: () => {
        this.message = 'Student deleted successfully.';
        this.loadStudents();
        if (this.editingId === studentId) {
          this.resetForm();
        }
      },
      error: () => {
        this.error = 'Unable to delete student.';
      },
    });
  }

  resetForm(): void {
    this.form = this.emptyForm();
    this.editingId = '';
  }

  private emptyForm(): Student {
    return {
      studentId: '',
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      department: '',
      semester: 1,
    };
  }
}
