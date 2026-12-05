import { useState } from "react";
import {
  loginWithBackend,
  registerWithBackend,
} from "../services/authApi";
import { syncBackendUser } from "../data/nileeduStore";

import "../styles/Login.css";

export default function Login({ onLogin }) {
  const [mode, setMode] = useState("login");
  const [role, setRole] = useState("Student");
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  function notify(text, error = false) {
    setMessage(text);
    setIsError(error);
  }

  function clearFields() {
    setName("");
    setIdentifier("");
    setEmail("");
    setPassword("");
  }

  async function handleLogin(event) {
    event.preventDefault();
    setMessage("");
    setIsSubmitting(true);

    try {
      const result = await loginWithBackend(
        email.trim().toLowerCase(),
        password,
        role,
      );

      if (!result?.ok || !result.user) {
        notify(result?.message || "Sign in failed. Please try again.", true);
        return;
      }

      const localUser = syncBackendUser(result.user);

      if (!localUser) {
        notify("Your account could not be synchronized. Please try again.", true);
        return;
      }

      onLogin(localUser);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleRegister(event) {
    event.preventDefault();
    setMessage("");

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const cleanIdentifier = identifier.trim();

    if (!cleanName || !cleanEmail || !password) {
      notify("Please complete all required fields.", true);
      return;
    }

    const minimumLength = role === "Student" ? 6 : 8;

    if (password.length < minimumLength) {
      notify(
        `Your password must have at least ${minimumLength} characters.`,
        true,
      );
      return;
    }

    if (!cleanIdentifier) {
      notify(
        role === "Student" ? "Enter your student ID." : "Enter your staff ID.",
        true,
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        name: cleanName,
        email: cleanEmail,
        password,
        role,
        ...(role === "Student"
          ? { student_id: cleanIdentifier }
          : { staff_id: cleanIdentifier }),
      };

      const result = await registerWithBackend(payload);

      if (!result?.ok) {
        notify(result?.message || "Registration failed.", true);
        return;
      }

      notify(
        `${role} registration submitted successfully. Your account is pending administrator approval. You can sign in after approval.`,
      );

      setMode("login");
      clearFields();
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <div className="auth-heading">
          <h1>NileEdu</h1>
          <p>University Learning Management System</p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={mode === "login" ? "active" : ""}
            onClick={() => {
              setMode("login");
              setMessage("");
              setIsError(false);
            }}
          >
            Sign in
          </button>

          <button
            type="button"
            className={mode === "register" ? "active" : ""}
            onClick={() => {
              setMode("register");
              setRole("Student");
              setMessage("");
              setIsError(false);
            }}
          >
            Register
          </button>
        </div>

        {mode === "login" ? (
          <form className="auth-form" onSubmit={handleLogin} autoComplete="off">
            <h2>Welcome back</h2>

            <label htmlFor="login-role">Account role</label>
            <select
              id="login-role"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              <option value="Student">Student</option>
              <option value="Lecturer">Lecturer</option>
              <option value="Administrator">Administrator</option>
            </select>

            <label htmlFor="login-email">Email address</label>
            <input
              id="login-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your email"
              required
            />

            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              required
            />

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Please wait..." : "Sign in"}
            </button>
          </form>
        ) : (
          <form
            className="auth-form"
            onSubmit={handleRegister}
            autoComplete="off"
          >
            <h2>Create an account</h2>

            <label htmlFor="register-role">Register as</label>
            <select
              id="register-role"
              value={role}
              onChange={(event) => {
                setRole(event.target.value);
                setIdentifier("");
                setMessage("");
                setIsError(false);
              }}
            >
              <option value="Student">Student</option>
              <option value="Lecturer">Lecturer</option>
            </select>

            <label htmlFor="register-name">Full name</label>
            <input
              id="register-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Enter your full name"
              required
            />

            <label htmlFor="register-identifier">
              {role === "Student" ? "Student ID" : "Staff ID"}
            </label>
            <input
              id="register-identifier"
              value={identifier}
              onChange={(event) => setIdentifier(event.target.value)}
              placeholder={
                role === "Student" ? "Enter student ID" : "Enter staff ID"
              }
              required
            />

            <label htmlFor="register-email">Email address</label>
            <input
              id="register-email"
              type="email"
              autoComplete="off"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Enter your email"
              required
            />

            <label htmlFor="register-password">Password</label>
            <input
              id="register-password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder={
                role === "Student"
                  ? "At least 6 characters"
                  : "At least 8 characters"
              }
              minLength={role === "Student" ? 6 : 8}
              required
            />

            {role === "Lecturer" && (
              <p className="registration-note">
                Lecturer accounts need administrator approval before sign-in.
              </p>
            )}

            <button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Please wait..." : `Create ${role} account`}
            </button>
          </form>
        )}

        {message && (
          <p
            className={isError ? "auth-message error" : "auth-message"}
            role="status"
          >
            {message}
          </p>
        )}

        <p className="auth-footer"></p>
      </section>
    </main>
  );
}
