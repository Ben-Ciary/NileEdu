const API_BASE = "/api";

async function getCsrfToken() {
  const response = await fetch(`${API_BASE}/csrf/`, {
    method: "GET",
    credentials: "include",
  });

  if (!response.ok) {
    throw new Error("Could not connect securely to the server.");
  }

  const data = await response.json();
  return data.csrfToken;
}

function getErrorMessage(data) {
  if (typeof data === "string") return data;

  if (data?.detail) return data.detail;

  if (data?.non_field_errors) {
    return data.non_field_errors.join(" ");
  }

  if (data && typeof data === "object") {
    const messages = Object.values(data).flatMap((value) =>
      Array.isArray(value) ? value : [value],
    );

    if (messages.length) return messages.join(" ");
  }

  return "The request failed. Please try again.";
}

async function postRequest(endpoint, payload) {
  try {
    const csrfToken = await getCsrfToken();

    const response = await fetch(`${API_BASE}/${endpoint}/`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRFToken": csrfToken,
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        ok: false,
        message: getErrorMessage(data),
      };
    }

    return {
      ok: true,
      user: data.user,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      message: "Could not reach the server. Please check that Django is running.",
    };
  }
}

export async function registerWithBackend(payload) {
  return postRequest("register", payload);
}

export async function loginWithBackend(email, password, role) {
  return postRequest("login", { email, password, role });
}

export async function getCurrentBackendUser() {
  try {
    const response = await fetch(`${API_BASE}/me/`, {
      method: "GET",
      credentials: "include",
    });

    if (!response.ok) return null;

    const data = await response.json();
    return data.user || null;
  } catch {
    return null;
  }
}

export async function logoutFromBackend() {
  return postRequest("logout", {});
}

export async function getBackendAccounts() {
  try {
    const response = await fetch(`${API_BASE}/admin/accounts/`, {
      method: "GET",
      credentials: "include",
      headers: {
        Accept: "application/json",
      },
    });

    const data = await response.json();

    if (!response.ok) {
      return {
        ok: false,
        accounts: [],
        message: data.detail || "Could not retrieve accounts.",
      };
    }

    return {
      ok: true,
      accounts: data.accounts || [],
      message: "",
    };
  } catch {
    return {
      ok: false,
      accounts: [],
      message: "Unable to connect to the server.",
    };
  }
}

export async function adminAccountAction(profileId, action) {
  try {
    const csrfToken = await getCsrfToken();

    const response = await fetch(
      `${API_BASE}/admin/accounts/${profileId}/${action}/`,
      {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
          "X-CSRFToken": csrfToken,
          Accept: "application/json",
        },
        body: JSON.stringify({}),
      },
    );

    const data = await response.json();

    if (!response.ok) {
      return {
        ok: false,
        account: null,
        message: data.detail || "Account action failed.",
      };
    }

    return {
      ok: true,
      account: data.account,
      message: data.message || "Account updated successfully.",
    };
  } catch {
    return {
      ok: false,
      account: null,
      message: "Unable to connect to the server.",
    };
  }
}
