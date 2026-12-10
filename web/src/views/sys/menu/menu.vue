<template>
  <div class="page-container">
    <el-card class="search-bar">
      <el-form
        :model="searchMenuForm"
        class="demo-form-inline"
        @keydown.enter="onMenuSearch"
        @submit.prevent
      >
        <el-row :gutter="24">
          <el-col v-bind="searchSpan">
            <el-form-item label="菜单名称">
              <el-input v-model="searchMenuForm.name" placeholder="请输入菜单名称" clearable />
            </el-form-item>
          </el-col>
          <el-col v-bind="searchSpan">
            <el-form-item label="菜单状态">
              <el-select v-model="searchMenuForm.status" placeholder="请选择菜单状态" clearable filterable>
                <el-option
                  v-for="item in enableStatusOptions"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col v-bind="searchSpan">
            <el-form-item>
              <el-button type="primary" plain @click="onMenuSearch">搜索</el-button>
              <el-button plain @click="onMenuReset">重置</el-button>
            </el-form-item>
          </el-col>
        </el-row>
      </el-form>
    </el-card>
    <el-card class="table-container">
      <el-row class="table-bar">
        <el-button type="primary" :icon="Plus" @click="addMenu" v-auth="'sys:menu:create'"
          >新增</el-button
        >
      </el-row>
      <div class="table-main" v-loading="queryLoading">
        <el-table :data="tableData" border row-key="id">
          <el-table-column label="菜单名称">
            <template #default="scope">
              {{ scope.row.meta?.title }}
            </template>
          </el-table-column>
          <el-table-column prop="name" label="菜单值" />
          <el-table-column prop="path" label="路径" />
          <el-table-column prop="status" label="菜单状态">
            <template #default="scope">
              <el-tag :type="scope.row.status === '0' ? 'success' : 'danger'">
                {{ getDictLabel(enableStatusOptions, scope.row.status) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="sort" label="排序" />
          <el-table-column prop="createBy" label="创建人" />
          <el-table-column prop="createdAt" label="创建时间">
            <template #default="scope">
              {{ transTime(scope.row.createdAt) }}
            </template>
          </el-table-column>
          <el-table-column prop="remark" label="备注" />
          <el-table-column label="操作" width="200" fixed="right">
            <template #default="scope">
              <el-button
                type="primary"
                link
                @click="addSubMenu(scope.row)"
                v-auth="'sys:menu:create'"
                >新增子菜单</el-button
              >
              <el-button
                type="primary"
                link
                v-auth="'sys:menu:update'"
                @click="updateMenu(scope.row)"
                >编辑</el-button
              >
              <el-button
                type="danger"
                v-auth="'sys:menu:remove'"
                link
                @click="delMenus(DeleteEnum.Single, scope.row)"
                >删除</el-button
              >
            </template>
          </el-table-column>
          <template #empty>
            <el-empty :image-size="200" />
          </template>
        </el-table>
      </div>
    </el-card>
    <menu-dialog
      :action="action"
      :menuTree="parentMenuTree"
      :parentId="parentId"
      :loading="actionLoading"
      :detailLoading="detailLoading"
      :current="currentMenu"
      v-model="visible"
      @cancel="cancelDialog"
      @confirm="runActionMenu"
    />
  </div>
</template>
<script setup lang="ts">
import { addMenuApi, deleteMenuApi, getMenuApi, getMenuOneApi, updateMenuApi } from './service.ts'
import { ActionEnum, DeleteEnum } from '@/enums/common.ts'
import { useDict } from '@/hooks/dict.hook.ts'
import type { SelectOptionItem, SelectTreeItem } from '@/types/global.ts'
import { transTime } from '@/utils/util.ts'
import type {
  CreateMenuType,
  MenuDetailType,
  MenuListType,
  UpdateMenuType,
} from '@/views/sys/menu/menu.type'
import MenuDialog from '@/views/sys/menu/MenuDialog.vue'
import { Plus } from '@element-plus/icons-vue'
import { computed, reactive, ref } from 'vue'
import { useRequest } from 'vue-request'
import { useSearchParams } from '@/composables/useSearchParams'

const { getDictOptions, getDictLabel } = useDict()

const enableStatusOptions = ref<SelectOptionItem[]>([])
getDictOptions('enableStatus').then((res) => {
  enableStatusOptions.value = res
})

const searchSpan = ref({
  xs: 24,
  sm: 12,
  md: 8,
  lg: 6,
  xl: 4,
})

// 初始搜索条件
const initialSearchForm = {
  name: undefined,
  status: undefined,
  current: 1,
}

const searchMenuForm = reactive({ ...initialSearchForm })

// 搜索条件保存恢复
const { reset: resetSearchParams } = useSearchParams(searchMenuForm)

const onMenuSearch = () => {
  searchMenuForm.current = 1
  runGetMenu()
}

const onMenuReset = () => {
  resetSearchParams(initialSearchForm)
  runGetMenu()
}

const tableData = ref<MenuListType[]>([])

const { loading: queryLoading, run: runGetMenu } = useRequest(
  () => {
    return getMenuApi({
      ...searchMenuForm,
    })
  },
  {
    manual: false,
    loadingKeep: 500,
    onSuccess: (res) => {
      tableData.value = res.data.list
    },
  },
)

function simplifyMenuTree(originalTree: MenuListType[]): SelectTreeItem<number>[] {
  return originalTree.map((item) => ({
    value: item.id,
    label: item.meta?.title || '',
    children: item.children && item.children.length > 0 ? simplifyMenuTree(item.children) : [],
  }))
}

const parentMenuTree = computed(() => {
  const treeList = simplifyMenuTree(tableData.value)
  return [
    {
      value: 0,
      label: '根菜单',
    },
    ...treeList,
  ]
})

const visible = ref<boolean>(false)
const action = ref<ActionEnum>(ActionEnum.Add)
const parentId = ref(0)
const addMenu = () => {
  parentId.value = 0
  action.value = ActionEnum.Add
  currentMenu.value = undefined
  visible.value = true
}

const addSubMenu = (row: MenuListType) => {
  parentId.value = row.id
  action.value = ActionEnum.Add
  currentMenu.value = undefined
  visible.value = true
}

const cancelDialog = () => {}

const { loading: actionLoading, run: runActionMenu } = useRequest(
  (values: CreateMenuType | UpdateMenuType) => {
    if (action.value === ActionEnum.Add) {
      return addMenuApi(values as CreateMenuType)
    }
    return updateMenuApi(values as UpdateMenuType)
  },
  {
    loadingKeep: 500,
    onSuccess: (res) => {
      visible.value = false
      const message = action.value === ActionEnum.Add ? '新增菜单成功' : '修改菜单成功'
      ElMessage.success(message)
      runGetMenu()
    },
  },
)
const currentMenu = ref<MenuDetailType | undefined>(undefined)
const { loading: detailLoading, run: runGetMenuOne } = useRequest(getMenuOneApi, {
  loadingKeep: 500,
  onSuccess: (res) => {
    currentMenu.value = {
      ...res.data,
      parentId: res.data.parentId || 0,
    }
  },
})

const updateMenu = (row: MenuListType) => {
  action.value = ActionEnum.Edit
  visible.value = true
  runGetMenuOne(row.id)
}

const { runAsync: runDeleteMenu } = useRequest(deleteMenuApi, {
  loadingKeep: 500,
})

const delMenus = (action: DeleteEnum, row: MenuListType) => {
  let message = '此操作将永久删除该菜单, 是否继续?'
  ElMessageBox.confirm(message, '提示', {
    confirmButtonText: '确定',
    cancelButtonText: '取消',
    type: 'warning',
    beforeClose: (action, instance, done) => {
      if (action === 'confirm') {
        instance.confirmButtonLoading = true
        instance.confirmButtonText = '正在删除...'
        runDeleteMenu(row.id)
          .then(() => {
            instance.confirmButtonLoading = false
            instance.confirmButtonText = '确定'
            done()
          })
          .catch(() => {
            instance.confirmButtonLoading = false
            instance.confirmButtonText = '确定'
          })
      } else {
        done()
      }
    },
  }).then(() => {
    ElMessage.success('删除成功')
    runGetMenu()
  })
}
</script>
<style scoped lang="scss">
.page-container {
}
</style>
