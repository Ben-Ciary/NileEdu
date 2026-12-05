import { useEffect, useState } from "react";
import { getPublicUser, updateProfile } from "../data/nileeduStore";
import "../styles/CoursesAssignments.css";

export default function Settings({ currentUser, onUserUpdate }) {
  const [name, setName] = useState(currentUser?.name || "");
  const [email, setEmail] = useState(currentUser?.email || "");
  const [notifications, setNotifications] = useState(
    currentUser?.preferences?.announcementNotifications ?? true,
  );
  const [message, setMessage] = useState("");

  // Keep the form updated if the signed-in user changes.
  useEffect(() => {
    setName(currentUser?.name || "");
    setEmail(currentUser?.email || "");
    setNotifications(
      currentUser?.preferences?.announcementNotifications ?? true,
    );
  }, [currentUser?.id]);

  function save(event) {
    event.preventDefault();
    setMessage("");

    if (!currentUser?.id) {
      setMessage("Your account could not be identified. Please sign in again.");
      return;
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName || !cleanEmail) {
      setMessage("Please enter your name and email address.");
      return;
    }

    const updates = {
      name: cleanName,
      email: cleanEmail,
      preferences: {
        ...(currentUser.preferences || {}),
        announcementNotifications: notifications,
      },
    };

    try {
      const result = updateProfile(currentUser.id, updates);

      if (result?.ok === false) {
        setMessage(result.message || "Could not save your profile.");
        return;
      }

      // Refresh the public user record from the shared store.
      const refreshedUser = getPublicUser(currentUser.id);

      if (!refreshedUser) {
        setMessage(
          "Your profile could not be refreshed. Please sign in again.",
        );
        return;
      }

      // Update the signed-in user in the application.
      onUserUpdate?.(refreshedUser);

      setName(refreshedUser.name || "");
      setEmail(refreshedUser.email || "");
      setNotifications(
        refreshedUser.preferences?.announcementNotifications ?? true,
      );

      setMessage("Your profile and settings have been saved.");
    } catch {
      setMessage("Could not save your profile. Please try again.");
    }
  }

  return (
    <div className="feature-page">
      <h1>Settings</h1>
      <p>Manage your profile and notification preferences.</p>

      <form className="feature-card settings-form" onSubmit={save}>
        <h2>Profile Information</h2>

        <label htmlFor="profile-name">Full name</label>
        <input
          id="profile-name"
          type="text"
          value={name}
          onChange={(event) => setName(event.target.value)}
          required
        />

        <label htmlFor="profile-email">Email address</label>
        <input
          id="profile-email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <label htmlFor="profile-role">Account role</label>
        <input id="profile-role" value={currentUser?.role || ""} readOnly />

        <label className="settings-check">
          <input
            type="checkbox"
            checked={notifications}
            onChange={(event) => setNotifications(event.target.checked)}
          />
          Receive announcement notifications
        </label>

        <button type="submit">Save Settings</button>

        {message && (
          <p className="feature-message" role="status">
            {message}
          </p>
        )}
      </form>
    </div>
  );
}
