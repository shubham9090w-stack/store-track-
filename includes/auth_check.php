<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: includes/auth_check.php
 * Purpose: Session protection middleware included at the top of every
 *          authenticated dashboard and module page.
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__) . '/config/app.php';

/**
 * Prevents browsers from caching authenticated dashboard pages so clicking
 * the Back button after logout never exposes private store data.
 */
function send_no_cache_headers(): void
{
    header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');
    header('Pragma: no-cache');
    header('Expires: 0');
}

/**
 * Verifies that an authenticated, active admin session exists.
 * Checks idle session timeout (60 min) and confirms active status in MySQL.
 */
function require_admin_auth(): void
{
    send_no_cache_headers();

    if (empty($_SESSION['admin_id'])) {
        set_flash('warning', 'Please sign in to access StoreTrack.');
        redirect('/auth/login.php');
    }

    // Idle session timeout guard (60 minutes)
    $timeoutSeconds = 3600;
    if (isset($_SESSION['last_activity']) && (time() - (int) $_SESSION['last_activity']) > $timeoutSeconds) {
        $_SESSION = [];
        session_destroy();
        session_start();
        set_flash('warning', 'Your session expired due to inactivity. Please sign in again.');
        redirect('/auth/login.php');
    }

    // Verify account still exists and remains active in MySQL
    try {
        $pdo = get_db();
        $stmt = $pdo->prepare('SELECT id, full_name, email, role, is_active FROM admins WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => (int) $_SESSION['admin_id']]);
        $admin = $stmt->fetch();

        if (!$admin || (int) $admin['is_active'] !== 1) {
            $_SESSION = [];
            session_destroy();
            session_start();
            set_flash('danger', 'This administrator account is inactive. Please contact the store owner.');
            redirect('/auth/login.php');
        }

        // Keep session identity synced if profile was updated in Settings
        $_SESSION['admin_name']  = (string) $admin['full_name'];
        $_SESSION['admin_email'] = (string) $admin['email'];
        $_SESSION['admin_role']  = (string) $admin['role'];
    } catch (PDOException $e) {
        error_log('[VastraFlow AuthCheck Warning] ' . $e->getMessage());
    }

    $_SESSION['last_activity'] = time();
}

/**
 * Returns the currently signed-in admin details from session.
 *
 * @return array{id: int, full_name: string, email: string, role: string}
 */
function current_admin(): array
{
    return [
        'id'        => (int) ($_SESSION['admin_id'] ?? 0),
        'full_name' => (string) ($_SESSION['admin_name'] ?? 'Administrator'),
        'email'     => (string) ($_SESSION['admin_email'] ?? ''),
        'role'      => (string) ($_SESSION['admin_role'] ?? 'Owner'),
    ];
}

require_admin_auth();
