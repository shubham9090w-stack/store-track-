<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: auth/logout.php
 * Module 1: Admin Authentication (Secure Logout)
 * ============================================================================
 *
 * BCA Academic Explanation — Proper Session Teardown:
 * ---------------------------------------------------
 * Simply calling session_destroy() is not enough on its own. Complete logout:
 *   1. Clears all keys from the $_SESSION superglobal array.
 *   2. Expires the browser's VASTRAFLOW_SESSID cookie in the past.
 *   3. Destroys the session file stored on the server.
 *   4. Starts a clean session solely to pass a one-time logout confirmation.
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/app.php';

// If submitted via POST, enforce CSRF validation
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
        set_flash('danger', 'Invalid logout request.');
        redirect('/modules/dashboard/index.php');
    }
}

// 1. Wipe all session data from memory
$_SESSION = [];

// 2. Expire the session cookie in the user's browser
if (ini_get('session.use_cookies')) {
    $params = session_get_cookie_params();
    setcookie(
        session_name(),
        '',
        [
            'expires'  => time() - 42000,
            'path'     => $params['path'],
            'domain'   => $params['domain'],
            'secure'   => (bool) $params['secure'],
            'httponly' => (bool) $params['httponly'],
            'samesite' => $params['samesite'] ?: 'Strict',
        ]
    );
}

// 3. Destroy server-side session storage
session_destroy();

// 4. Start fresh anonymous session for flash confirmation on login screen
session_start();
session_regenerate_id(true);
set_flash('success', 'You have been signed out securely.');
redirect('/auth/login.php');
