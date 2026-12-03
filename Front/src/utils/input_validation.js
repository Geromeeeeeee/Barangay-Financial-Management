export const isValidName = (value) => {
    if (typeof value !== "string") return false;

    const name = value.trim();

    return (
        Array.from(name).length >= 1 &&
        Array.from(name).length <= 100 &&
        /^\p{L}[\p{L}\p{M}]*(?:(?: +|['’-]|\.[ ]*)\p{L}[\p{L}\p{M}]*)*\.?$/u.test(name)
    );
};

export const isValidUsername = (value) => {
    return (
        typeof value === "string" &&
        /^(?!\.)(?!.*\.\.)[a-z0-9.]{6,30}$/i.test(value)
    );
};

export const isValidEmail = (value) => {
    return (
        typeof value === "string" &&
        value.trim().length <= 254 &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
    );
};

export const isValidPassword = (value) => {
    return (
        typeof value === "string" &&
        /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)[a-zA-Z\d!@#$%^&*]{6,12}$/.test(value)
    );
};

export const validateRegistration = (data) => {
    const errors = {};

    if (!isValidName(data.firstName)) {
        errors.firstName =
            "Enter a valid first name using letters, spaces, hyphens, apostrophes or periods.";
    }

    if (!isValidName(data.lastName)) {
        errors.lastName =
            "Enter a valid last name using letters, spaces, hyphens, apostrophes or periods.";
    }

    if (!isValidEmail(data.email)) {
        errors.email = "Enter a valid email address.";
    }

    if (!isValidUsername(data.userName)) {
        errors.userName =
            "Use 6–30 characters containing letters, numbers or periods. No leading or consecutive periods.";
    }

    if (!isValidPassword(data.password)) {
        errors.password =
            "Use 6–12 characters with uppercase, lowercase and a number. Allowed symbols: !@#$%^&*";
    }

    if (!data.confirmPass || data.confirmPass !== data.password) {
        errors.confirmPass = "Passwords do not match.";
    }

    return errors;
};