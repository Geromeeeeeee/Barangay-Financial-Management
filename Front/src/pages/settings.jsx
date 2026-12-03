import { useState, useRef } from "react";
import axios from "axios";
import { useRole } from "../custom_hooks/use_role";
import { useToast } from "../context/toast_context";
import { isValidName, isValidEmail, isValidPassword } from "../utils/input_validation";
import BackButton from "../components/back_button";
import "../styles/settings.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost/Capstone/Back/endpoints/";
const BASE_URL = import.meta.env.VITE_BASE_URL || "http://localhost/Capstone/Back/";

const IconUser = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "18px", height: "18px" }}>
        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
        <circle cx="12" cy="7" r="4" />
    </svg>
);

const IconLock = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "18px", height: "18px" }}>
        <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
        <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
);

const IconCamera = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "16px", height: "16px" }}>
        <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
        <circle cx="12" cy="13" r="4" />
    </svg>
);

const EyeIcon = ({ open }) => {
    return open ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "18px", height: "18px" }}>
            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
            <line x1="1" y1="1" x2="23" y2="23" />
        </svg>
    ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "18px", height: "18px" }}>
            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
            <circle cx="12" cy="12" r="3" />
        </svg>
    );
};

const getProfileErrors = (profile) => {
    const errors = {};

    if (!isValidName(profile.firstName)) {
        errors.firstName = "Use a valid first name containing letters, spaces, hyphens, apostrophes or periods.";
    }

    if (!isValidName(profile.lastName)) {
        errors.lastName = "Use a valid last name containing letters, spaces, hyphens, apostrophes or periods.";
    }

    if (!isValidEmail(profile.email)) {
        errors.email = "Please enter a valid email address.";
    }

    const phone = String(profile.phone || "").trim();
    const digits = phone.replace(/\D/g, "");

    if (
        phone &&
        (
            phone.length > 40 ||
            !/^\+?[\d ()-]+$/.test(phone) ||
            digits.length < 7 ||
            digits.length > 15
        )
    ) {
        errors.phone = "Please enter a valid phone number.";
    }

    return errors;
};

const FieldError = ({ message }) => {
    if (!message) return null;

    return (
        <small
            role="alert"
            style={{
                color: "var(--danger-color, #b91c1c)",
                fontSize: "0.75rem",
                lineHeight: "1.5",
                fontWeight: 500
            }}
        >
            {message}
        </small>
    );
};

export default function Settings() {
    const { user } = useRole();
    const { showToast } = useToast();

    const [activeTab, setActiveTab] = useState("profile");
    const [loading, setLoading] = useState(false);

    const fileInputRef = useRef(null);

    const [profile, setProfile] = useState({
        firstName: user?.firstName || "",
        lastName: user?.lastName || "",
        email: user?.email || "",
        phone: user?.phone || ""
    });

    const [avatarFile, setAvatarFile] = useState(null);

    const [preview, setPreview] = useState(
        user?.profile_picture
            ? `${BASE_URL}${user.profile_picture}`
            : null
    );

    const [passwords, setPasswords] = useState({
        currentPassword: "",
        newPassword: "",
        confirmPassword: ""
    });

    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const [showSaveModal, setShowSaveModal] = useState(false);
    const [showPasswordModal, setShowPasswordModal] = useState(false);

    const [touchedFields, setTouchedFields] = useState({});
    const [attemptedSubmit, setAttemptedSubmit] = useState(false);

    const profileErrors = getProfileErrors(profile);

    const getFieldError = (name) => {
        if (!attemptedSubmit && !touchedFields[name]) {
            return null;
        }

        return profileErrors[name] || null;
    };

    const getFieldStyle = (name) => {
        return getFieldError(name)
            ? {
                borderColor: "#dc2626",
                boxShadow: "0 0 0 2px rgba(220, 38, 38, 0.08)"
            }
            : undefined;
    };

    const handleProfileChange = (e) => {
        const { name, value } = e.target;

        setProfile(previous => ({
            ...previous,
            [name]: value
        }));

        setTouchedFields(previous => ({
            ...previous,
            [name]: true
        }));
    };

    const handlePasswordChange = (e) => {
        const { name, value } = e.target;

        setPasswords(previous => ({
            ...previous,
            [name]: value
        }));
    };

    const handleAvatarChange = (e) => {
        const file = e.target.files[0];

        e.target.value = "";

        if (!file) return;

        if (!["image/jpeg", "image/png"].includes(file.type)) {
            showToast("Profile pictures must be JPG or PNG images.", "error");
            return;
        }

        if (file.size > 5 * 1024 * 1024) {
            showToast("Profile pictures must not exceed 5 MB.", "error");
            return;
        }

        if (preview?.startsWith("blob:")) {
            URL.revokeObjectURL(preview);
        }

        setAvatarFile(file);
        setPreview(URL.createObjectURL(file));
    };

    const handleCancelProfile = () => {
        setProfile({
            firstName: user?.firstName || "",
            lastName: user?.lastName || "",
            email: user?.email || "",
            phone: user?.phone || ""
        });

        if (preview?.startsWith("blob:")) {
            URL.revokeObjectURL(preview);
        }

        setAvatarFile(null);

        setPreview(
            user?.profile_picture
                ? `${BASE_URL}${user.profile_picture}`
                : null
        );

        setTouchedFields({});
        setAttemptedSubmit(false);
    };

    const validateProfile = () => {
        setAttemptedSubmit(true);

        const errors = getProfileErrors(profile);

        if (Object.keys(errors).length > 0) {
            showToast("Please correct the invalid profile information.", "error");
            return false;
        }

        return true;
    };

    const handleProfileSubmit = (e) => {
        e.preventDefault();

        if (loading || !validateProfile()) return;

        setShowSaveModal(true);
    };

    const updateProfile = async () => {
        if (loading) return;

        if (!validateProfile()) {
            setShowSaveModal(false);
            return;
        }

        setShowSaveModal(false);
        setLoading(true);

        const normalizedProfile = {
            firstName: profile.firstName.trim(),
            lastName: profile.lastName.trim(),
            email: profile.email.trim(),
            phone: String(profile.phone || "").trim()
        };

        const formData = new FormData();

        formData.append("action", "update_info");
        formData.append("firstName", normalizedProfile.firstName);
        formData.append("lastName", normalizedProfile.lastName);
        formData.append("email", normalizedProfile.email);
        formData.append("phone", normalizedProfile.phone);

        if (avatarFile) {
            formData.append("avatar", avatarFile);
        }

        try {
            const res = await axios.post(
                `${API_URL}user/update_profile.php`,
                formData,
                { withCredentials: true }
            );

            if (res.data.status === "success") {
                showToast(res.data.message, "success");

                const newPicPath = res.data.profile_picture;

                if (preview?.startsWith("blob:")) {
                    URL.revokeObjectURL(preview);
                }

                setPreview(
                    newPicPath
                        ? `${BASE_URL}${newPicPath}`
                        : null
                );

                const currentUser =
                    JSON.parse(localStorage.getItem("user")) || user;

                const updatedUser = {
                    ...currentUser,
                    ...normalizedProfile,
                    profile_picture: newPicPath
                };

                localStorage.setItem(
                    "user",
                    JSON.stringify(updatedUser)
                );

                setAvatarFile(null);
                setTouchedFields({});
                setAttemptedSubmit(false);

                setTimeout(() => window.location.reload(), 1000);
            } else {
                showToast(res.data.message, "error");
            }

        } catch (err) {
            showToast(
                err.response?.data?.message ||
                "Failed to update profile.",
                "error"
            );
        } finally {
            setLoading(false);
        }
    };

    const validatePasswords = () => {
        if (!passwords.currentPassword) {
            showToast("Please enter your current password.", "error");
            return false;
        }

        if (!isValidPassword(passwords.newPassword)) {
            showToast(
                "Password must be 6–12 characters with uppercase, lowercase and a number. Allowed symbols: !@#$%^&*",
                "error"
            );
            return false;
        }

        if (passwords.newPassword !== passwords.confirmPassword) {
            showToast("New passwords do not match.", "error");
            return false;
        }

        if (passwords.currentPassword === passwords.newPassword) {
            showToast(
                "New password must be different from the current password.",
                "error"
            );
            return false;
        }

        return true;
    };

    const executeChangePassword = async () => {
        if (loading) return;

        if (!validatePasswords()) {
            setShowPasswordModal(false);
            return;
        }

        setLoading(true);

        try {
            const res = await axios.post(
                `${API_URL}user/update_profile.php`,
                {
                    action: "change_password",
                    ...passwords
                },
                { withCredentials: true }
            );

            if (res.data.status === "success") {
                showToast(res.data.message, "success");

                setPasswords({
                    currentPassword: "",
                    newPassword: "",
                    confirmPassword: ""
                });

                setShowPasswordModal(false);
            } else {
                showToast(res.data.message, "error");
                setShowPasswordModal(false);
            }

        } catch (err) {
            showToast(
                err.response?.data?.message ||
                "Failed to change password.",
                "error"
            );

            setShowPasswordModal(false);
        } finally {
            setLoading(false);
        }
    };

    const handlePasswordSubmit = (e) => {
        e.preventDefault();

        if (loading || !validatePasswords()) return;

        setShowPasswordModal(true);
    };

    const formatRole = (role) => {
        const map = {
            admin: "Administrator",
            treasurer: "Treasurer",
            staff: "Staff",
            sk_chairman: "SK Chairman",
            sk_member: "SK Member"
        };

        return map[role] || role;
    };

    return (
        <div className="settings-page">
            <BackButton />

            <header className="settings-header">
                <h1>Account Settings</h1>
                <p>Manage your personal information and security preferences.</p>
            </header>

            <div className="settings-layout">
                <aside className="settings-sidebar">
                    <div className="settings-sidebar-title">
                        Account
                    </div>

                    <button
                        className={`settings-nav-btn ${activeTab === "profile" ? "active" : ""}`}
                        onClick={() => setActiveTab("profile")}
                    >
                        <IconUser /> Profile Information
                    </button>

                    <button
                        className={`settings-nav-btn ${activeTab === "security" ? "active" : ""}`}
                        onClick={() => setActiveTab("security")}
                    >
                        <IconLock /> Security & Password
                    </button>
                </aside>

                <main className="settings-content">
                    {activeTab === "profile" && (
                        <div className="settings-panel">
                            <div className="settings-panel-header">
                                <div className="avatar-wrapper">
                                    <div className="avatar-preview">
                                        {preview ? (
                                            <img src={preview} alt="Avatar" />
                                        ) : (
                                            <span className="avatar-initials">
                                                {profile.firstName?.charAt(0)}
                                                {profile.lastName?.charAt(0)}
                                            </span>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        className="avatar-edit-btn"
                                        aria-label="Change profile picture"
                                        disabled={loading}
                                        onClick={() => fileInputRef.current.click()}
                                    >
                                        <IconCamera />
                                    </button>

                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        accept="image/jpeg,image/png"
                                        onChange={handleAvatarChange}
                                        style={{ display: "none" }}
                                    />
                                </div>

                                <div className="settings-panel-title">
                                    <h2>
                                        {profile.firstName} {profile.lastName}
                                    </h2>

                                    <p>Manage your personal details below.</p>
                                </div>
                            </div>

                            <form
                                onSubmit={handleProfileSubmit}
                                className="settings-form-grid"
                            >
                                <div className="form-group full-width">
                                    <label style={{ color: "#94a3b8", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "1px" }}>
                                        System Information
                                    </label>

                                    <div style={{ display: "flex", gap: "20px", background: "#f8fafc", padding: "12px 16px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                                        <div style={{ flex: 1 }}>
                                            <span style={{ fontSize: "0.75rem", color: "#64748b", display: "block" }}>
                                                Username
                                            </span>

                                            <strong style={{ fontSize: "0.9rem", color: "#0f172a" }}>
                                                @{user?.username}
                                            </strong>
                                        </div>

                                        <div style={{ flex: 1 }}>
                                            <span style={{ fontSize: "0.75rem", color: "#64748b", display: "block" }}>
                                                Role / Designation
                                            </span>

                                            <strong style={{ fontSize: "0.9rem", color: "#166534" }}>
                                                {formatRole(user?.role)}
                                            </strong>
                                        </div>
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="settings-first-name">
                                        First Name
                                    </label>

                                    <input
                                        id="settings-first-name"
                                        name="firstName"
                                        value={profile.firstName}
                                        onChange={handleProfileChange}
                                        autoComplete="given-name"
                                        maxLength={100}
                                        disabled={loading}
                                        aria-invalid={Boolean(getFieldError("firstName"))}
                                        style={getFieldStyle("firstName")}
                                        required
                                    />

                                    <FieldError message={getFieldError("firstName")} />
                                </div>

                                <div className="form-group">
                                    <label htmlFor="settings-last-name">
                                        Last Name
                                    </label>

                                    <input
                                        id="settings-last-name"
                                        name="lastName"
                                        value={profile.lastName}
                                        onChange={handleProfileChange}
                                        autoComplete="family-name"
                                        maxLength={100}
                                        disabled={loading}
                                        aria-invalid={Boolean(getFieldError("lastName"))}
                                        style={getFieldStyle("lastName")}
                                        required
                                    />

                                    <FieldError message={getFieldError("lastName")} />
                                </div>

                                <div className="form-group full-width">
                                    <label htmlFor="settings-email">
                                        Email Address
                                    </label>

                                    <input
                                        id="settings-email"
                                        type="email"
                                        name="email"
                                        value={profile.email}
                                        onChange={handleProfileChange}
                                        autoComplete="email"
                                        maxLength={254}
                                        disabled={loading}
                                        aria-invalid={Boolean(getFieldError("email"))}
                                        style={getFieldStyle("email")}
                                        required
                                    />

                                    <FieldError message={getFieldError("email")} />
                                </div>

                                <div className="form-group full-width">
                                    <label htmlFor="settings-phone">
                                        Phone Number
                                    </label>

                                    <input
                                        id="settings-phone"
                                        type="tel"
                                        name="phone"
                                        placeholder="09XX XXX XXXX"
                                        value={profile.phone}
                                        onChange={handleProfileChange}
                                        autoComplete="tel"
                                        maxLength={40}
                                        disabled={loading}
                                        aria-invalid={Boolean(getFieldError("phone"))}
                                        style={getFieldStyle("phone")}
                                    />

                                    <FieldError message={getFieldError("phone")} />
                                </div>

                                <div
                                    className="form-footer full-width"
                                    style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}
                                >
                                    <button
                                        type="button"
                                        className="btn-outline"
                                        onClick={handleCancelProfile}
                                        disabled={loading}
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="submit"
                                        className="btn-primary"
                                        disabled={loading}
                                    >
                                        {loading ? "Saving..." : "Save Changes"}
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    {activeTab === "security" && (
                        <div className="settings-panel">
                            <div className="settings-panel-header">
                                <div className="settings-panel-title">
                                    <h2>Security & Password</h2>

                                    <p>
                                        Update your password to keep your account secure.
                                    </p>
                                </div>
                            </div>

                            <form
                                onSubmit={handlePasswordSubmit}
                                className="settings-form-grid"
                            >
                                <div className="form-group full-width">
                                    <label htmlFor="settings-current-password">
                                        Current Password
                                    </label>

                                    <div className="password-input-wrap">
                                        <input
                                            id="settings-current-password"
                                            type={showCurrent ? "text" : "password"}
                                            name="currentPassword"
                                            value={passwords.currentPassword}
                                            onChange={handlePasswordChange}
                                            autoComplete="current-password"
                                            disabled={loading}
                                            required
                                        />

                                        <button
                                            type="button"
                                            onClick={() => setShowCurrent(!showCurrent)}
                                            className="eye-btn"
                                            aria-label={showCurrent ? "Hide password" : "Show password"}
                                        >
                                            <EyeIcon open={showCurrent} />
                                        </button>
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label htmlFor="settings-new-password">
                                        New Password
                                    </label>

                                    <div className="password-input-wrap">
                                        <input
                                            id="settings-new-password"
                                            type={showNew ? "text" : "password"}
                                            name="newPassword"
                                            value={passwords.newPassword}
                                            onChange={handlePasswordChange}
                                            autoComplete="new-password"
                                            disabled={loading}
                                            required
                                        />

                                        <button
                                            type="button"
                                            onClick={() => setShowNew(!showNew)}
                                            className="eye-btn"
                                            aria-label={showNew ? "Hide password" : "Show password"}
                                        >
                                            <EyeIcon open={showNew} />
                                        </button>
                                    </div>

                                    {passwords.newPassword &&
                                        !isValidPassword(passwords.newPassword) && (
                                            <FieldError message="Use 6–12 characters with uppercase, lowercase and a number. Allowed symbols: !@#$%^&*" />
                                        )}
                                </div>

                                <div className="form-group">
                                    <label htmlFor="settings-confirm-password">
                                        Confirm New Password
                                    </label>

                                    <div className="password-input-wrap">
                                        <input
                                            id="settings-confirm-password"
                                            type={showConfirm ? "text" : "password"}
                                            name="confirmPassword"
                                            value={passwords.confirmPassword}
                                            onChange={handlePasswordChange}
                                            autoComplete="new-password"
                                            disabled={loading}
                                            required
                                        />

                                        <button
                                            type="button"
                                            onClick={() => setShowConfirm(!showConfirm)}
                                            className="eye-btn"
                                            aria-label={showConfirm ? "Hide password" : "Show password"}
                                        >
                                            <EyeIcon open={showConfirm} />
                                        </button>
                                    </div>

                                    {passwords.confirmPassword &&
                                        passwords.newPassword !== passwords.confirmPassword && (
                                            <FieldError message="Passwords do not match." />
                                        )}
                                </div>

                                <div
                                    className="form-footer full-width"
                                    style={{ display: "flex", justifyContent: "flex-end", gap: "10px" }}
                                >
                                    <button
                                        type="button"
                                        className="btn-outline"
                                        onClick={() => {
                                            setPasswords({
                                                currentPassword: "",
                                                newPassword: "",
                                                confirmPassword: ""
                                            });
                                        }}
                                        disabled={loading}
                                    >
                                        Cancel
                                    </button>

                                    <button
                                        type="submit"
                                        className="btn-primary"
                                        disabled={loading}
                                    >
                                        {loading ? "Updating..." : "Update Password"}
                                    </button>
                                </div>
                            </form>

                            <div style={{ padding: "0 32px 32px", textAlign: "center", color: "#94a3b8", fontSize: "0.8rem" }}>
                                Need to deactivate your account? Please contact the Barangay Administrator.
                            </div>
                        </div>
                    )}
                </main>
            </div>

            {showSaveModal && (
                <div
                    className="logout-modal-backdrop"
                    onClick={() => !loading && setShowSaveModal(false)}
                >
                    <div
                        className="logout-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            className="logout-modal-icon"
                            style={{ background: "#eff6ff", color: "#2563eb" }}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "24px", height: "24px" }}>
                                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                            </svg>
                        </div>

                        <h3>Save Changes?</h3>

                        <p>
                            Are you sure you want to update your profile information?
                        </p>

                        <div className="logout-modal-actions">
                            <button
                                type="button"
                                className="logout-modal-cancel"
                                onClick={() => setShowSaveModal(false)}
                                disabled={loading}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="logout-modal-confirm btn-blue"
                                onClick={updateProfile}
                                disabled={loading}
                            >
                                {loading ? "Saving..." : "Yes, Save"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showPasswordModal && (
                <div
                    className="logout-modal-backdrop"
                    onClick={() => !loading && setShowPasswordModal(false)}
                >
                    <div
                        className="logout-modal"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div
                            className="logout-modal-icon"
                            style={{ background: "#eff6ff", color: "#2563eb" }}
                        >
                            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ width: "24px", height: "24px" }}>
                                <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
                                <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                            </svg>
                        </div>

                        <h3>Update Password?</h3>

                        <p>
                            Are you sure you want to change your password? You will need to use the new password on your next login.
                        </p>

                        <div className="logout-modal-actions">
                            <button
                                type="button"
                                className="logout-modal-cancel"
                                onClick={() => setShowPasswordModal(false)}
                                disabled={loading}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="logout-modal-confirm btn-blue"
                                onClick={executeChangePassword}
                                disabled={loading}
                            >
                                {loading ? "Updating..." : "Yes, Update"}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}