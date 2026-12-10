import { SysMenu } from '@prisma/client';
import { Request } from 'express';
import IP2Region from 'ip2region';
import path from 'node:path';
import { v4 as uuidv4 } from 'uuid';

export interface MenuTreeNode extends Omit<SysMenu, 'children'> {
  children: MenuTreeNode[];
  meta?: {
    title?: string;
    icon?: string;
    [key: string]: unknown;
  };
}

export function buildMenuTree(
  menus: SysMenu[],
  rootValue: number | null = null,
): MenuTreeNode[] {
  const menuMap = new Map<number, MenuTreeNode>();
  const rootMenus: MenuTreeNode[] = [];

  // 创建ID映射
  menus.forEach((menu) => {
    menuMap.set(menu.id, { ...menu, children: [] });
  });

  // 构建树关系
  menus.forEach((menu) => {
    const node = menuMap.get(menu.id)!;
    if (menu.parentId === rootValue) {
      // 根节点
      rootMenus.push(node);
    } else {
      // 子节点
      const parent = menuMap.get(menu.parentId!);
      if (parent) {
        parent.children.push(node);
      }
    }
  });

  // 按排序字段整理
  const sortChildren = (node: MenuTreeNode) => {
    if (node.children?.length) {
      node.children.sort((a, b) => a.sort - b.sort);
      node.children.forEach(sortChildren);
    }
  };

  rootMenus.sort((a, b) => a.sort - b.sort);
  rootMenus.forEach(sortChildren);

  return rootMenus;
}

export * from '@app/utils';
