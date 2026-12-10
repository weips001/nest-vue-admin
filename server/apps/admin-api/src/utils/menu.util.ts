import { SelectTreeItem } from '@app/common/types/common.type';
import type { MenuTreeNode } from './util';

export function simplifyMenuTree(
  originalTree: MenuTreeNode[],
): SelectTreeItem<number>[] {
  return originalTree.map((item) => ({
    value: item.id,
    label: item.meta?.title || '',
    children:
      item.children && item.children.length > 0
        ? simplifyMenuTree(item.children)
        : [],
  }));
}
