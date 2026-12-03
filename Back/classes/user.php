<?php

require_once __DIR__ . '/../helpers/input_validation.php';

class User
{
    private PDO $database;

    public function __construct(PDO $pdo)
    {
        $this->database = $pdo;
    }

    public function get_user($username)
    {
        $stmt = $this->database->prepare(
            'SELECT * FROM users WHERE username = :username'
        );

        $stmt->execute([
            'username' => $username
        ]);

        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function get_user_by_id($id)
    {
        $stmt = $this->database->prepare(
            'SELECT * FROM users WHERE id = :id LIMIT 1'
        );

        $stmt->execute([
            'id' => $id
        ]);

        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function get_user_uid($uid)
    {
        $stmt = $this->database->prepare(
            'SELECT password FROM users WHERE id = :user_id'
        );

        $stmt->execute([
            'user_id' => $uid
        ]);

        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    public function login($username, $password)
    {
        $user = $this->get_user($username);

        if (!$user) {
            return [
                'success' => false,
                'status' => 'account_not_found'
            ];
        }

        if (!password_verify($password, $user['password'])) {
            return [
                'success' => false,
                'status' => 'Incorrect_password'
            ];
        }

        if (isset($user['status'])) {
            if ($user['status'] === 'pending') {
                return [
                    'success' => false,
                    'status' => 'pending_approval'
                ];
            }

            if ($user['status'] === 'rejected') {
                return [
                    'success' => false,
                    'status' => 'account_rejected'
                ];
            }
        }

        return [
            'success' => true,
            'user' => [
                'id' => $user['id'],
                'username' => $user['username'],
                'first_name' => $user['first_name'],
                'last_name' => $user['last_name'],
                'email' => $user['email'],
                'role' => $user['role'],
                'profile_picture' => $user['profile_picture'] ?? null
            ]
        ];
    }

    public function sign_up(
        $email,
        $password,
        $first_name,
        $last_name,
        $role,
        $username,
        $invite_code
    ) {
        if (
            !is_string($email) ||
            !is_string($password) ||
            !is_string($first_name) ||
            !is_string($last_name) ||
            !is_string($username) ||
            !is_string($invite_code)
        ) {
            return [
                'success' => false,
                'status' => 'invalid_input',
                'message' => 'Invalid registration information.'
            ];
        }

        $email = trim($email);
        $first_name = trim($first_name);
        $last_name = trim($last_name);

        if (!InputValidation::isValidName($first_name)) {
            return [
                'success' => false,
                'status' => 'invalid_first_name',
                'message' => 'First name must contain 1-100 characters using only letters, spaces, hyphens, apostrophes, and periods.'
            ];
        }

        if (!InputValidation::isValidName($last_name)) {
            return [
                'success' => false,
                'status' => 'invalid_last_name',
                'message' => 'Last name must contain 1-100 characters using only letters, spaces, hyphens, apostrophes, and periods.'
            ];
        }

        if (!InputValidation::isValidEmail($email)) {
            return [
                'success' => false,
                'status' => 'invalid_email',
                'message' => 'Please enter a valid email address.'
            ];
        }

        if (!InputValidation::isValidUsername($username)) {
            return [
                'success' => false,
                'status' => 'invalid_username',
                'message' => 'Username must be 6-30 characters, using only letters, numbers, and periods.'
            ];
        }

        if (!InputValidation::isValidPassword($password)) {
            return [
                'success' => false,
                'status' => 'weak_password',
                'message' => 'Password must be 6-12 characters with uppercase, lowercase, and a number.'
            ];
        }

        if (trim($invite_code) === '') {
            return [
                'success' => false,
                'status' => 'invalid_invite',
                'message' => 'An invite code is required.'
            ];
        }

        require_once __DIR__ . '/invite.php';

        $invite = new Invite($this->database);
        $check = $invite->validate_code($invite_code);

        if (!$check['valid']) {
            return [
                'success' => false,
                'status' => 'invalid_invite',
                'message' => $check['message']
            ];
        }

        if (
            isset($check['email']) &&
            strtolower($email) !== strtolower(trim($check['email']))
        ) {
            return [
                'success' => false,
                'status' => 'email_mismatch',
                'message' => 'The email address provided does not match the recipient of this invite code.'
            ];
        }

        $user = $this->get_user($username);

        if ($user) {
            return [
                'success' => false,
                'status' => 'username_taken',
                'message' => "Username '{$username}' is already taken."
            ];
        }

        $stmt = $this->database->prepare(
            'SELECT id FROM users WHERE email = :email LIMIT 1'
        );

        $stmt->execute([
            'email' => $email
        ]);

        if ($stmt->fetch()) {
            return [
                'success' => false,
                'status' => 'email_taken',
                'message' => "Email '{$email}' is already registered."
            ];
        }

        $hashed_password = password_hash(
            $password,
            PASSWORD_DEFAULT
        );

        $stmt = $this->database->prepare("
            INSERT INTO users
                (
                    username,
                    email,
                    password,
                    first_name,
                    last_name,
                    role,
                    status
                )
            VALUES
                (
                    :username,
                    :email,
                    :password,
                    :first_name,
                    :last_name,
                    :role,
                    'active'
                )
        ");

        $stmt->execute([
            'username' => $username,
            'email' => $email,
            'password' => $hashed_password,
            'first_name' => $first_name,
            'last_name' => $last_name,
            'role' => strtolower($check['role'])
        ]);

        $new_user_id = $this->database->lastInsertId();

        $invite->mark_used(
            $check['id'],
            $new_user_id
        );

        return [
            'success' => true,
            'status' => 'account_created'
        ];
    }

    public function Logout()
    {
        session_unset();
        session_destroy();
    }

    public function change_pass($old_pass, $new_pass, $uid)
    {
        $curr_pass = $this->get_user_uid($uid);

        if (password_verify($old_pass, $curr_pass['password'])) {
            $hash = password_hash(
                $new_pass,
                PASSWORD_DEFAULT
            );

            $stmt = $this->database->prepare(
                'UPDATE users SET password = :new_pass WHERE id = :user_id'
            );

            $stmt->execute([
                'new_pass' => $hash,
                'user_id' => $uid
            ]);

            return true;
        }

        return false;
    }

    public function get_pending()
    {
        $stmt = $this->database->query("
            SELECT
                id,
                first_name AS firstName,
                last_name AS lastName,
                username AS userName,
                email,
                role,
                status,
                created_at AS createdAt
            FROM users
            WHERE status = 'pending'
            ORDER BY created_at ASC
        ");

        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function approve($id, $admin_id = null)
    {
        $stmt = $this->database->prepare("
            UPDATE users
            SET
                status = 'active',
                approved_by = :admin_id,
                approved_at = NOW()
            WHERE id = :id
                AND status = 'pending'
        ");

        $stmt->execute([
            'admin_id' => $admin_id,
            'id' => $id
        ]);

        return $stmt->rowCount() > 0;
    }

    public function reject($id, $admin_id = null)
    {
        $stmt = $this->database->prepare("
            UPDATE users
            SET
                status = 'rejected',
                approved_by = :admin_id,
                approved_at = NOW()
            WHERE id = :id
                AND status = 'pending'
        ");

        $stmt->execute([
            'admin_id' => $admin_id,
            'id' => $id
        ]);

        return $stmt->rowCount() > 0;
    }
}