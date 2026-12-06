<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: config/database.php
 * Purpose: Secure MySQL database connectivity using PHP PDO (Singleton)
 * ============================================================================
 *
 * BCA Academic Explanation:
 * -------------------------
 * 1. Why PDO instead of mysqli?
 *    PDO (PHP Data Objects) supports named prepared statements (:email, :id),
 *    throws structured PDOException errors, supports ACID transactions
 *    (beginTransaction / commit / rollBack), and enforces strict data binding.
 *
 * 2. Why ATTR_EMULATE_PREPARES => false?
 *    Disabling emulated prepares forces MySQL itself to parse the SQL query
 *    separately from user-supplied parameters, eliminating SQL injection risk.
 *
 * 3. Credential Isolation:
 *    Database credentials live strictly on the server inside this PHP file
 *    (or server environment variables) and are NEVER exposed to browser JS.
 */

declare(strict_types=1);

// XAMPP default local MySQL credentials (can be overridden via server env vars)
define('DB_HOST', getenv('VF_DB_HOST') ?: '127.0.0.1');
define('DB_PORT', getenv('VF_DB_PORT') ?: '3306');
define('DB_NAME', getenv('VF_DB_NAME') ?: 'vastraflow_db');
define('DB_USER', getenv('VF_DB_USER') ?: 'root');
define('DB_PASS', getenv('VF_DB_PASS') !== false ? (string) getenv('VF_DB_PASS') : '');
define('DB_CHARSET', 'utf8mb4');

/**
 * Returns a single shared PDO instance for the lifetime of the HTTP request.
 *
 * @return PDO Active MySQL database connection
 * @throws RuntimeException When MySQL connection fails
 */
function get_db(): PDO
{
    static $pdo = null;

    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%s;dbname=%s;charset=%s',
        DB_HOST,
        DB_PORT,
        DB_NAME,
        DB_CHARSET
    );

    $options = [
        // Throw PDOException on database errors for clean try/catch handling
        PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
        // Return rows as associative arrays by default ($row['name'])
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        // Use native MySQL prepared statements (critical against SQL injection)
        PDO::ATTR_EMULATE_PREPARES   => false,
        // Ensure consistent UTF-8 Unicode encoding for ₹ symbol and names
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci",
    ];

    try {
        $pdo = new PDO($dsn, DB_USER, DB_PASS, $options);
    } catch (PDOException $e) {
        // Log technical details on server only; never expose raw credentials to user
        error_log('[VastraFlow DB Error] ' . $e->getMessage());
        http_response_code(500);
        exit('Database connection error. Please ensure MySQL is running in XAMPP and vastraflow_db is imported.');
    }

    return $pdo;
}
