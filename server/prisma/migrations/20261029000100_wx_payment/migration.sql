-- CreateTable
CREATE TABLE `pay_order` (
    `id` VARCHAR(36) NOT NULL,
    `out_trade_no` VARCHAR(32) NOT NULL,
    `wx_user_id` VARCHAR(36) NOT NULL,
    `provider` VARCHAR(16) NOT NULL,
    `app_id` VARCHAR(128) NOT NULL,
    `mch_id` VARCHAR(128) NOT NULL,
    `payer_open_id` VARCHAR(128) NOT NULL,
    `subject` VARCHAR(127) NOT NULL,
    `amount_cents` INTEGER NOT NULL,
    `currency` CHAR(3) NOT NULL DEFAULT 'CNY',
    `status` VARCHAR(16) NOT NULL DEFAULT 'CREATED',
    `transaction_id` VARCHAR(64) NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `request_hash` CHAR(64) NOT NULL,
    `prepay_id` VARCHAR(128) NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `paid_at` DATETIME(3) NULL,
    `closed_at` DATETIME(3) NULL,
    `next_sync_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `sync_attempts` INTEGER NOT NULL DEFAULT 0,
    `lease_owner` VARCHAR(36) NULL,
    `lease_until` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pay_order_out_trade_no_key`(`out_trade_no`),
    UNIQUE INDEX `pay_order_transaction_id_key`(`transaction_id`),
    INDEX `pay_order_status_next_sync_at_lease_until_idx`(`status`, `next_sync_at`, `lease_until`),
    INDEX `pay_order_wx_user_id_created_at_idx`(`wx_user_id`, `created_at`),
    UNIQUE INDEX `pay_order_wx_user_id_request_key_key`(`wx_user_id`, `request_key`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pay_refund` (
    `id` VARCHAR(36) NOT NULL,
    `pay_order_id` VARCHAR(36) NOT NULL,
    `out_refund_no` VARCHAR(32) NOT NULL,
    `refund_id` VARCHAR(64) NULL,
    `amount_cents` INTEGER NOT NULL,
    `status` VARCHAR(16) NOT NULL DEFAULT 'PENDING',
    `reason` VARCHAR(80) NOT NULL,
    `requested_by_id` VARCHAR(36) NOT NULL,
    `request_key` VARCHAR(128) NOT NULL,
    `request_hash` CHAR(64) NOT NULL,
    `refunded_at` DATETIME(3) NULL,
    `next_sync_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `sync_attempts` INTEGER NOT NULL DEFAULT 0,
    `lease_owner` VARCHAR(36) NULL,
    `lease_until` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `pay_refund_pay_order_id_key`(`pay_order_id`),
    UNIQUE INDEX `pay_refund_out_refund_no_key`(`out_refund_no`),
    UNIQUE INDEX `pay_refund_refund_id_key`(`refund_id`),
    INDEX `pay_refund_status_next_sync_at_lease_until_idx`(`status`, `next_sync_at`, `lease_until`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pay_notification` (
    `id` VARCHAR(36) NOT NULL,
    `provider` VARCHAR(16) NOT NULL,
    `event_id` VARCHAR(128) NOT NULL,
    `event_type` VARCHAR(64) NOT NULL,
    `resource_no` VARCHAR(32) NOT NULL,
    `payload_hash` CHAR(64) NOT NULL,
    `processed_at` DATETIME(3) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `pay_notification_provider_event_id_key`(`provider`, `event_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `pay_order` ADD CONSTRAINT `pay_order_wx_user_id_fkey` FOREIGN KEY (`wx_user_id`) REFERENCES `wx_user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pay_refund` ADD CONSTRAINT `pay_refund_pay_order_id_fkey` FOREIGN KEY (`pay_order_id`) REFERENCES `pay_order`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
