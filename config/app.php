<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: config/app.php
 * Purpose: Core application constants, security helpers, INR formatting,
 *          CSRF token management, flash messaging, and shop settings loader.
 * ============================================================================
 */

declare(strict_types=1);

// Set default timezone to Indian Standard Time (IST) for accurate daily reports
date_default_timezone_set('Asia/Kolkata');

// Base URL path when hosted under XAMPP htdocs/storetrack or htdocs/vastraflow
if (!defined('BASE_URL')) {
    $scriptName = str_replace('\\', '/', $_SERVER['SCRIPT_NAME'] ?? '');
    if (str_contains($scriptName, '/storetrack/')) {
        define('BASE_URL', '/storetrack');
    } elseif (str_contains($scriptName, '/vastraflow/')) {
        define('BASE_URL', '/vastraflow');
    } else {
        define('BASE_URL', '');
    }
}

define('APP_NAME', 'StoreTrack');
define('UPLOAD_DIR_PRODUCTS', dirname(__DIR__) . '/assets/images/products/');
define('UPLOAD_MAX_BYTES', 2 * 1024 * 1024); // 2 MB max image upload

// Configure hardened PHP session cookies before starting the session
if (session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || ((int) ($_SERVER['SERVER_PORT'] ?? 80) === 443);

    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'domain'   => '',
        'secure'   => $isHttps,
        'httponly' => true,      // Prevents JavaScript from reading PHPSESSID
        'samesite' => 'Strict',  // Mitigates cross-site request forgery
    ]);
    session_name('VASTRAFLOW_SESSID');
    session_start();
}

require_once __DIR__ . '/database.php';

/**
 * Escapes dynamic output for safe HTML rendering (prevents XSS attacks).
 */
function e(?string $value): string
{
    return htmlspecialchars((string) ($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/**
 * Builds an absolute app URL relative to BASE_URL.
 */
function app_url(string $path = ''): string
{
    $cleanPath = '/' . ltrim($path, '/');
    return rtrim(BASE_URL, '/') . $cleanPath;
}

/**
 * Performs a clean HTTP redirect and stops script execution immediately.
 */
function redirect(string $path): never
{
    header('Location: ' . app_url($path));
    exit;
}

/**
 * Formats a numeric value using the Indian numbering system (e.g., ₹1,24,500.00).
 *
 * How Indian grouping works:
 * - Last 3 digits before decimal stay together (hundreds).
 * - Remaining leading digits are grouped in pairs (thousands, lakhs, crores).
 */
function format_inr(float|int|string $amount, bool $withSymbol = true): string
{
    $num = (float) $amount;
    $isNegative = $num < 0;
    $abs = abs($num);

    $formatted = number_format($abs, 2, '.', '');
    [$intPart, $decPart] = explode('.', $formatted);

    if (strlen($intPart) > 3) {
        $lastThree = substr($intPart, -3);
        $rest = substr($intPart, 0, -3);
        $rest = preg_replace('/\B(?=(\d{2})+(?!\d))/', ',', $rest);
        $grouped = $rest . ',' . $lastThree;
    } else {
        $grouped = $intPart;
    }

    $prefix = ($isNegative ? '-' : '') . ($withSymbol ? '₹' : '');
    return $prefix . $grouped . '.' . $decPart;
}

/**
 * Generates or returns the per-session CSRF token to protect POST forms.
 */
function csrf_token(): string
{
    if (empty($_SESSION['csrf_token'])) {
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
    }
    return (string) $_SESSION['csrf_token'];
}

/**
 * Renders a hidden CSRF input field inside HTML forms.
 */
function csrf_field(): string
{
    return '<input type="hidden" name="csrf_token" value="' . e(csrf_token()) . '">';
}

/**
 * Verifies the submitted CSRF token using timing-safe hash_equals().
 */
function verify_csrf(?string $submittedToken): bool
{
    $sessionToken = $_SESSION['csrf_token'] ?? '';
    if ($sessionToken === '' || $submittedToken === null || $submittedToken === '') {
        return false;
    }
    return hash_equals($sessionToken, $submittedToken);
}

/**
 * Stores a one-time flash message in session (types: success, danger, warning, info).
 */
function set_flash(string $type, string $message): void
{
    $_SESSION['flash_message'] = [
        'type'    => $type,
        'message' => $message,
    ];
}

/**
 * Retrieves and clears the one-time flash message.
 *
 * @return array{type: string, message: string}|null
 */
function get_flash(): ?array
{
    if (empty($_SESSION['flash_message'])) {
        return null;
    }
    $flash = $_SESSION['flash_message'];
    unset($_SESSION['flash_message']);
    return $flash;
}

/**
 * Loads persistent shop configuration from the shop_settings MySQL table.
 * Cached statically per request to avoid redundant queries.
 *
 * @return array<string, mixed>
 */
function get_shop_settings(): array
{
    static $settings = null;

    if ($settings !== null) {
        return $settings;
    }

    try {
        $pdo = get_db();
        $stmt = $pdo->query('SELECT * FROM shop_settings WHERE id = 1 LIMIT 1');
        $row = $stmt->fetch();
        if ($row) {
            $settings = $row;
            return $settings;
        }
    } catch (Throwable $e) {
        error_log('[VastraFlow Settings Load Warning] ' . $e->getMessage());
    }

    // Safe fallback defaults if settings row has not been initialized yet
    $settings = [
        'id'               => 1,
        'shop_name'        => 'StoreTrack Apparel',
        'tagline'          => 'Contemporary Clothing & Ethnic Wear',
        'address'          => '42 MG Road, Commercial Complex',
        'city'             => 'Pune',
        'state'            => 'Maharashtra',
        'pincode'          => '411001',
        'phone'            => '+91 98201 44510',
        'email'            => 'billing@storetrack.in',
        'gstin'            => '27AABCV4829K1Z5',
        'default_gst_rate' => 12.00,
        'invoice_prefix'   => 'ST',
        'currency_symbol'  => '₹',
        'receipt_footer'   => 'Thank you for shopping with StoreTrack. Exchange within 7 days with original tag & invoice.',
    ];

    return $settings;
}
