<?php

session_start();

require_once '../../header.php';
require_once '../../helpers/input_validation.php';

function profileError($message, $statusCode = 400)
{
    http_response_code($statusCode);

    echo json_encode([
        'status' => 'error',
        'message' => $message
    ]);

    exit();
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    profileError('Invalid request method.', 405);
}

$uid = $_SESSION['uid'] ?? null;

if (!$uid) {
    profileError('Unauthorized.', 401);
}

$contentType = $_SERVER['CONTENT_TYPE'] ?? '';

$isMultipart =
    stripos($contentType, 'multipart/form-data') !== false;

if ($isMultipart) {
    $data = $_POST;
} else {
    $data = json_decode(
        file_get_contents("php://input"),
        true
    );

    if (
        json_last_error() !== JSON_ERROR_NONE ||
        !is_array($data)
    ) {
        profileError('Invalid request data.');
    }
}

$action = $data['action'] ?? '';

if (!in_array($action, ['update_info', 'change_password'], true)) {
    profileError('Invalid request action.');
}

$newAvatarPath = null;

try {
    if ($action === 'update_info') {
        $fields = [
            'firstName',
            'lastName',
            'email',
            'phone'
        ];

        foreach ($fields as $field) {
            if (
                array_key_exists($field, $data) &&
                !is_string($data[$field])
            ) {
                profileError('Invalid input format.');
            }
        }

        $firstName = trim($data['firstName'] ?? '');
        $lastName = trim($data['lastName'] ?? '');
        $email = trim($data['email'] ?? '');
        $phone = trim($data['phone'] ?? '');

        if (!InputValidation::isValidName($firstName)) {
            profileError(
                'First name must contain 1-100 characters using only letters, spaces, hyphens, apostrophes, and periods.'
            );
        }

        if (!InputValidation::isValidName($lastName)) {
            profileError(
                'Last name must contain 1-100 characters using only letters, spaces, hyphens, apostrophes, and periods.'
            );
        }

        if (!InputValidation::isValidEmail($email)) {
            profileError('Please enter a valid email address.');
        }

        if ($phone !== '') {
            $phoneDigits = preg_replace('/\D/', '', $phone);

            if (
                strlen($phone) > 40 ||
                !preg_match('/\A\+?[\d ()-]+\z/', $phone) ||
                strlen($phoneDigits) < 7 ||
                strlen($phoneDigits) > 15
            ) {
                profileError('Please enter a valid phone number.');
            }
        }

        $stmt = $pdo->prepare("
            SELECT profile_picture
            FROM users
            WHERE id = :id
            LIMIT 1
        ");

        $stmt->execute([
            'id' => $uid
        ]);

        $currentUser = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$currentUser) {
            profileError('User account not found.', 404);
        }

        $stmt = $pdo->prepare("
            SELECT id
            FROM users
            WHERE email = :email
                AND id <> :id
            LIMIT 1
        ");

        $stmt->execute([
            'email' => $email,
            'id' => $uid
        ]);

        if ($stmt->fetch(PDO::FETCH_ASSOC)) {
            profileError(
                'This email address is already registered to another account.',
                409
            );
        }

        $profilePicture =
            $currentUser['profile_picture'] ?? null;

        if (isset($_FILES['avatar'])) {
            $avatar = $_FILES['avatar'];

            if (
                !isset($avatar['error']) ||
                !is_int($avatar['error'])
            ) {
                profileError('Invalid profile picture upload.');
            }

            if ($avatar['error'] !== UPLOAD_ERR_NO_FILE) {
                if ($avatar['error'] !== UPLOAD_ERR_OK) {
                    profileError('Failed to upload profile picture.');
                }

                if (
                    !isset($avatar['tmp_name'], $avatar['size']) ||
                    !is_string($avatar['tmp_name']) ||
                    !is_int($avatar['size']) ||
                    !is_uploaded_file($avatar['tmp_name'])
                ) {
                    profileError('Invalid profile picture upload.');
                }

                if (
                    $avatar['size'] <= 0 ||
                    $avatar['size'] > 5 * 1024 * 1024
                ) {
                    profileError(
                        'Profile pictures must not exceed 5 MB.'
                    );
                }

                $allowedMimeTypes = [
                    'image/jpeg' => 'jpg',
                    'image/png' => 'png'
                ];

                $finfo = new finfo(FILEINFO_MIME_TYPE);

                $mimeType = $finfo->file(
                    $avatar['tmp_name']
                );

                if (!isset($allowedMimeTypes[$mimeType])) {
                    profileError(
                        'Profile pictures must be JPG or PNG images.'
                    );
                }

                $imageInfo = @getimagesize(
                    $avatar['tmp_name']
                );

                if (
                    $imageInfo === false ||
                    ($imageInfo['mime'] ?? '') !== $mimeType
                ) {
                    profileError('Invalid image file.');
                }

                $uploadDir =
                    __DIR__ . '/../../uploads/avatars/';

                if (
                    !is_dir($uploadDir) &&
                    !mkdir($uploadDir, 0750, true) &&
                    !is_dir($uploadDir)
                ) {
                    throw new RuntimeException(
                        'Unable to create avatar directory.'
                    );
                }

                $safeFilename =
                    'avatar_' .
                    bin2hex(random_bytes(16)) .
                    '.' .
                    $allowedMimeTypes[$mimeType];

                $destination =
                    $uploadDir . $safeFilename;

                if (
                    !move_uploaded_file(
                        $avatar['tmp_name'],
                        $destination
                    )
                ) {
                    throw new RuntimeException(
                        'Unable to save profile picture.'
                    );
                }

                $newAvatarPath = $destination;

                $profilePicture =
                    'uploads/avatars/' . $safeFilename;
            }
        }

        $stmt = $pdo->prepare("
            UPDATE users
            SET
                first_name = :fn,
                last_name = :ln,
                email = :em,
                profile_picture = :pic
            WHERE id = :id
        ");

        $stmt->execute([
            'fn' => $firstName,
            'ln' => $lastName,
            'em' => $email,
            'pic' => $profilePicture,
            'id' => $uid
        ]);

        $newAvatarPath = null;

        echo json_encode([
            'status' => 'success',
            'message' => 'Profile updated successfully!',
            'profile_picture' => $profilePicture
        ]);

        exit();
    }

    if ($action === 'change_password') {
        $current = $data['currentPassword'] ?? '';
        $new = $data['newPassword'] ?? '';
        $confirm = $data['confirmPassword'] ?? '';

        if (
            !is_string($current) ||
            !is_string($new) ||
            !is_string($confirm)
        ) {
            profileError('Invalid password input.');
        }

        if (
            $current === '' ||
            $new === '' ||
            $confirm === ''
        ) {
            profileError('All password fields are required.');
        }

        if (!InputValidation::isValidPassword($new)) {
            profileError(
                'Password must be 6-12 characters with uppercase, lowercase, and a number. Allowed symbols: !@#$%^&*'
            );
        }

        if ($new !== $confirm) {
            profileError('New passwords do not match.');
        }

        $stmt = $pdo->prepare("
            SELECT password
            FROM users
            WHERE id = :id
            LIMIT 1
        ");

        $stmt->execute([
            'id' => $uid
        ]);

        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            profileError('User account not found.', 404);
        }

        if (!password_verify($current, $user['password'])) {
            profileError('Incorrect current password.');
        }

        if ($current === $new) {
            profileError(
                'New password must be different from the current password.'
            );
        }

        $newHash = password_hash(
            $new,
            PASSWORD_DEFAULT
        );

        $stmt = $pdo->prepare("
            UPDATE users
            SET password = :pw
            WHERE id = :id
        ");

        $stmt->execute([
            'pw' => $newHash,
            'id' => $uid
        ]);

        echo json_encode([
            'status' => 'success',
            'message' => 'Password changed successfully!'
        ]);

        exit();
    }

} catch (Throwable $e) {
    if (
        $newAvatarPath !== null &&
        is_file($newAvatarPath)
    ) {
        @unlink($newAvatarPath);
    }

    error_log(
        'Profile update error: ' . $e->getMessage()
    );

    profileError(
        'An unexpected error occurred. Please try again.',
        500
    );
}