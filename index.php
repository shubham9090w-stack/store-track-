<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: index.php
 * Purpose: Root application router for XAMPP (http://localhost/vastraflow/)
 * ============================================================================
 */

declare(strict_types=1);

require_once __DIR__ . '/config/app.php';

if (!empty($_SESSION['admin_id'])) {
    redirect('/modules/dashboard/index.php');
}

redirect('/auth/login.php');
