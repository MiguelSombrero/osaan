import assert from 'node:assert/strict';
import { test } from 'node:test';
import { selectMutationScope } from './mutation-scope.mjs';

const SERVICE = 'microservices/employee-service/src';
const PACKAGE = 'com/github/miguelsombrero/osaan/employee_service';

test('selects the changed production classes of each Maven module by name', () => {
  const scope = selectMutationScope([
    `${SERVICE}/main/java/${PACKAGE}/api/EmployeeController.java`,
    `${SERVICE}/main/java/${PACKAGE}/domain/Employee.java`,
    'microservices/osaan-core/src/main/java/com/github/miguelsombrero/osaan/core/web/ErrorContractCustomizer.java',
  ]);

  assert.deepEqual(scope.java, [
    {
      module: 'employee-service',
      classes: [
        'com.github.miguelsombrero.osaan.employee_service.api.EmployeeController',
        'com.github.miguelsombrero.osaan.employee_service.domain.Employee',
      ],
    },
    {
      module: 'osaan-core',
      classes: ['com.github.miguelsombrero.osaan.core.web.ErrorContractCustomizer'],
    },
  ]);
  assert.deepEqual(scope.ui, []);
});

test('selects the changed production files of both UIs, grouped by project', () => {
  const scope = selectMutationScope([
    'ui/osaan-ui/src/lib/route-handler.ts',
    'ui/osaan-ui/src/components/SkillFilter.tsx',
    'ui/osaan-admin-ui/frontend/src/skill/hooks/useSkillSearchParams.ts',
  ]);

  assert.deepEqual(scope.ui, [
    {
      project: 'ui/osaan-ui',
      files: ['src/components/SkillFilter.tsx', 'src/lib/route-handler.ts'],
    },
    {
      project: 'ui/osaan-admin-ui/frontend',
      files: ['src/skill/hooks/useSkillSearchParams.ts'],
    },
  ]);
  assert.deepEqual(scope.java, []);
});

test('never selects tests, test support, generated code or non-code files', () => {
  const scope = selectMutationScope([
    `${SERVICE}/test/java/${PACKAGE}/api/EmployeeControllerTest.java`,
    `${SERVICE}/test/resources/application.yaml`,
    `${SERVICE}/main/resources/db/migration/V1__employees.sql`,
    `${SERVICE}/main/java/${PACKAGE}/package-info.java`,
    `${SERVICE}/main/java/${PACKAGE}/generated/EmployeeDto.java`,
    'microservices/employee-service/openapi/employee-service.json',
    'microservices/pom.xml',
    'ui/osaan-ui/src/lib/__tests__/route-handler.test.ts',
    'ui/osaan-ui/src/components/SkillFilter.test.tsx',
    'ui/osaan-ui/src/test/renderWithProviders.tsx',
    'ui/osaan-ui/src/setupTests.ts',
    'ui/osaan-ui/src/api/generated/skills/skills.ts',
    'ui/osaan-ui/src/types/env.d.ts',
    'ui/osaan-ui/src/locales/fi.json',
    'ui/osaan-ui/orval/mapping.ts',
    'ui/osaan-ui/vitest.config.ts',
    'ui/osaan-admin-ui/frontend/src/skill/components/__tests__/SkillList.test.tsx',
    'ui/osaan-admin-ui/frontend/src/test/mocks/data.ts',
    'ui/osaan-admin-ui/frontend/src/api/generated/skills.ts',
    'ui/osaan-admin-ui/frontend/vite.config.ts',
    'ui/osaan-admin-ui/backend/src/app.js',
    'e2e/tests/smoke/smoke.spec.ts',
    'scripts/mutation-scope.mjs',
  ]);

  assert.deepEqual(scope, { java: [], ui: [] });
});

test('lists a class or file once, however often it is given', () => {
  const file = `${SERVICE}/main/java/${PACKAGE}/domain/Employee.java`;

  assert.deepEqual(selectMutationScope([file, file]).java[0].classes, [
    'com.github.miguelsombrero.osaan.employee_service.domain.Employee',
  ]);
});
