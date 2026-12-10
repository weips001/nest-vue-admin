-- CreateTable
CREATE TABLE `wx_user` (
    `id` VARCHAR(36) NOT NULL,
    `provider` VARCHAR(16) NOT NULL,
    `app_id` VARCHAR(128) NOT NULL,
    `open_id` VARCHAR(128) NOT NULL,
    `union_id` VARCHAR(128) NULL,
    `nick_name` VARCHAR(30) NOT NULL DEFAULT '微信用户',
    `avatar_file_id` VARCHAR(36) NULL,
    `status` CHAR(1) NOT NULL DEFAULT '0',
    `remark` VARCHAR(500) NULL,
    `token_version` INTEGER NOT NULL DEFAULT 0,
    `last_login_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wx_user_status_created_at_idx`(`status`, `created_at`),
    UNIQUE INDEX `wx_user_provider_app_id_open_id_key`(`provider`, `app_id`, `open_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wx_session` (
    `id` VARCHAR(36) NOT NULL,
    `wx_user_id` VARCHAR(36) NOT NULL,
    `refresh_token_hash` CHAR(64) NOT NULL,
    `expires_at` DATETIME(3) NOT NULL,
    `revoked_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `wx_session_wx_user_id_expires_at_idx`(`wx_user_id`, `expires_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `wx_file` (
    `id` VARCHAR(36) NOT NULL,
    `wx_user_id` VARCHAR(36) NOT NULL,
    `key` VARCHAR(255) NOT NULL,
    `url` VARCHAR(512) NOT NULL,
    `mime` VARCHAR(64) NOT NULL,
    `size` INTEGER NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `wx_file_key_key`(`key`),
    INDEX `wx_file_wx_user_id_idx`(`wx_user_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `wx_user` ADD CONSTRAINT `wx_user_avatar_file_id_fkey` FOREIGN KEY (`avatar_file_id`) REFERENCES `wx_file`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wx_session` ADD CONSTRAINT `wx_session_wx_user_id_fkey` FOREIGN KEY (`wx_user_id`) REFERENCES `wx_user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `wx_file` ADD CONSTRAINT `wx_file_wx_user_id_fkey` FOREIGN KEY (`wx_user_id`) REFERENCES `wx_user`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;
