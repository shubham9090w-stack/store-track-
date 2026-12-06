<?php
/**
 * ============================================================================
 * VastraFlow – Smart Clothing Shop Management System
 * File: modules/inventory/categories.php
 * Module 3: Clothing Category Management Endpoint (POST only, CSRF protected)
 * ============================================================================
 */

declare(strict_types=1);

require_once dirname(__DIR__, 2) . '/includes/auth_check.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    redirect('/modules/inventory/index.php');
}

if (!verify_csrf((string) ($_POST['csrf_token'] ?? ''))) {
    set_flash('danger', 'Security token mismatch. Please try again.');
    redirect('/modules/inventory/index.php');
}

$pdo    = get_db();
$action = (string) ($_POST['action'] ?? '');

if ($action === 'add') {
    $name = trim((string) ($_POST['name'] ?? ''));
    $desc = trim((string) ($_POST['description'] ?? ''));

    if ($name === '') {
        set_flash('danger', 'Category name is required.');
        redirect('/modules/inventory/index.php');
    }

    $slug = strtolower(trim((string) preg_replace('/[^a-zA-Z0-9]+/', '-', $name), '-'));
    if ($slug === '') {
        $slug = 'cat-' . time();
    }

    try {
        $stmt = $pdo->prepare(
            'INSERT INTO categories (name, slug, description) VALUES (:name, :slug, :description)'
        );
        $stmt->execute([
            ':name'        => $name,
            ':slug'        => $slug,
            ':description' => $desc !== '' ? $desc : null,
        ]);
        set_flash('success', "Category \"{$name}\" added.");
    } catch (PDOException $e) {
        if ((string) $e->getCode() === '23000') {
            set_flash('warning', "Category \"{$name}\" already exists.");
        } else {
            error_log('[VastraFlow Category Add Error] ' . $e->getMessage());
            set_flash('danger', 'Unable to add category.');
        }
    }
} elseif ($action === 'delete') {
    $catId = (int) ($_POST['category_id'] ?? 0);
    if ($catId > 0) {
        try {
            $totalCats = (int) $pdo->query('SELECT COUNT(*) FROM categories')->fetchColumn();
            $check = $pdo->prepare('SELECT COUNT(*) FROM products WHERE category_id = :id');
            $check->execute([':id' => $catId]);
            if ($totalCats <= 1) {
                set_flash('warning', 'At least one clothing category must remain active.');
            } elseif ((int) $check->fetchColumn() > 0) {
                set_flash('warning', 'Cannot remove a category that still has linked products.');
            } else {
                $del = $pdo->prepare('DELETE FROM categories WHERE id = :id');
                $del->execute([':id' => $catId]);
                set_flash('success', 'Category removed.');
            }
        } catch (PDOException $e) {
            error_log('[VastraFlow Category Delete Error] ' . $e->getMessage());
            set_flash('danger', 'Unable to delete category.');
        }
    }
}

redirect('/modules/inventory/index.php');
