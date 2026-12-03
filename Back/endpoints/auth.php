<?php

session_start();

require_once '../header.php';
require_once '../classes/user.php';
require_once '../classes/invite.php';
require_once '../classes/audit.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);

    echo json_encode([
        'status' => 'invalid_method',
        'message' => 'Invalid request method.'
    ]);

    exit();
}

$data = json_decode(
    file_get_contents("php://input"),
    true
);

if (json_last_error() !== JSON_ERROR_NONE || !is_array($data)) {
    http_response_code(400);

    echo json_encode([
        'status' => 'invalid_input',
        'message' => 'Invalid request data.'
    ]);

    exit();
}

$fields = [
    'email',
    'password',
    'action',
    'role',
    'firstName',
    'lastName',
    'userName',
    'inviteCode'
];

foreach ($fields as $field) {
    if (
        array_key_exists($field, $data) &&
        !is_string($data[$field])
    ) {
        http_response_code(400);

        echo json_encode([
            'status' => 'invalid_input',
            'message' => 'Invalid input format.'
        ]);

        exit();
    }
}

$email = trim($data['email'] ?? '');
$password = $data['password'] ?? '';
$action = $data['action'] ?? '';
$role = $data['role'] ?? '';
$first_name = trim($data['firstName'] ?? '');
$last_name = trim($data['lastName'] ?? '');
$username = $data['userName'] ?? '';
$invite_code = trim($data['inviteCode'] ?? '');

$allowed_actions = [
    'signup',
    'login',
    'logOut',
    'validateInvite',
    'me'
];

if (!in_array($action, $allowed_actions, true)) {
    echo json_encode([
        'status' => 'invalid_action',
        'message' => 'Invalid request action.'
    ]);

    exit();
}

try {
    $user = new User($pdo);
    $audit = new Audit($pdo);

    if ($action === 'signup') {
        $result = $user->sign_up(
            $email,
            $password,
            $first_name,
            $last_name,
            $role,
            $username,
            $invite_code
        );

        if ($result['success']) {
            $audit->log(
                'Sign Up',
                "Created new account: {$username} ({$email})"
            );

            echo json_encode([
                'status' => 'account_created'
            ]);
        } else {
            echo json_encode([
                'status' => $result['status'],
                'message' => $result['message'] ?? null
            ]);
        }

        exit();
    }

    if ($action === 'login') {
        if (
            trim($username) === '' ||
            $password === ''
        ) {
            echo json_encode([
                'status' => 'invalid_input',
                'message' => 'Username and password are required.'
            ]);

            exit();
        }

        if (
            strlen($username) > 255 ||
            strlen($password) > 1024
        ) {
            echo json_encode([
                'status' => 'invalid_input',
                'message' => 'Invalid login credentials.'
            ]);

            exit();
        }

        $result = $user->login(
            $username,
            $password
        );

        if ($result['success']) {
            session_regenerate_id(true);

            $_SESSION['uid'] = $result['user']['id'];
            $_SESSION['role'] = $result['user']['role'];

            echo json_encode([
                'status' => 'logged',
                'user' => [
                    'id' => $result['user']['id'],
                    'username' => $result['user']['username'],
                    'firstName' => $result['user']['first_name'],
                    'lastName' => $result['user']['last_name'],
                    'email' => $result['user']['email'],
                    'role' => $result['user']['role'],
                    'profile_picture' =>
                        $result['user']['profile_picture'] ?? null
                ]
            ]);
        } else {
            echo json_encode([
                'status' => $result['status']
            ]);
        }

        exit();
    }

    if ($action === 'logOut') {
        $user->Logout();

        echo json_encode([
            'status' => 'logged_out'
        ]);

        exit();
    }

    if ($action === 'validateInvite') {
        if (
            $invite_code === '' ||
            strlen($invite_code) > 255
        ) {
            echo json_encode([
                'valid' => false,
                'message' => 'Please enter a valid invite code.'
            ]);

            exit();
        }

        $invite = new Invite($pdo);

        $check = $invite->validate_code(
            $invite_code
        );

        echo json_encode($check);

        exit();
    }

    if ($action === 'me') {
        if (!isset($_SESSION['uid'])) {
            echo json_encode([
                'success' => false,
                'message' => 'Not logged in'
            ]);

            exit();
        }

        $u = $user->get_user_by_id(
            $_SESSION['uid']
        );

        if (!$u) {
            echo json_encode([
                'success' => false,
                'message' => 'User not found'
            ]);

            exit();
        }

        echo json_encode([
            'success' => true,
            'user' => [
                'id' => $u['id'],
                'username' => $u['username'],
                'firstName' => $u['first_name'],
                'lastName' => $u['last_name'],
                'email' => $u['email'],
                'role' => $u['role'],
                'profile_picture' =>
                    $u['profile_picture'] ?? null
            ]
        ]);

        exit();
    }

} catch (Throwable $e) {
    error_log(
        'Authentication error: ' . $e->getMessage()
    );

    http_response_code(500);

    echo json_encode([
        'status' => 'server_error',
        'message' => 'An unexpected error occurred. Please try again.'
    ]);

    exit();
}