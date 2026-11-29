# AdminSkillsApi

All URIs are relative to *http://localhost*

|Method | HTTP request | Description|
|------------- | ------------- | -------------|
|[**createSkill**](#createskill) | **POST** /v1/admin/skills | Create Skill|
|[**deleteSkill**](#deleteskill) | **DELETE** /v1/admin/skills/{skillId} | Delete skill|

# **createSkill**
> SkillDto createSkill(skillDto)

Creates new skill and returns created skill with generated ID.

### Example

```typescript
import {
    AdminSkillsApi,
    Configuration,
    SkillDto
} from './api';

const configuration = new Configuration();
const apiInstance = new AdminSkillsApi(configuration);

let skillDto: SkillDto; //

const { status, data } = await apiInstance.createSkill(
    skillDto
);
```

### Parameters

|Name | Type | Description  | Notes|
|------------- | ------------- | ------------- | -------------|
| **skillDto** | **SkillDto**|  | |


### Return type

**SkillDto**

### Authorization

[bearer](../README.md#bearer)

### HTTP request headers

 - **Content-Type**: application/json
 - **Accept**: */*


### HTTP response details
| Status code | Description | Response headers |
|-------------|-------------|------------------|
|**201** | Created |  -  |
|**400** | Bad Request |  -  |
|**401** | Unauthorized |  -  |
|**403** | Forbidden |  -  |
|**404** | Not Found |  -  |
|**500** | Internal Server Error |  -  |

[[Back to top]](#) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to Model list]](../README.md#documentation-for-models) [[Back to README]](../README.md)

# **deleteSkill**
> SkillDto deleteSkill()

Delete skill by ID

### Example

```typescript
import {
    AdminSkillsApi,
    Configuration
} from './api';

const configuration = new Configuration();
const apiInstance = new AdminSkillsApi(configuration);

let skillId: string; // (default to undefined)

const { status, data } = await apiInstance.deleteSkill(
    skillId
);
```

### Parameters

|Name | Type | Description  | Notes|
|------------- | ------------- | ------------- | -------------|
| **skillId** | [**string**] |  | defaults to undefined|


### Return type

**SkillDto**

### Authorization

[bearer](../README.md#bearer)

### HTTP request headers

 - **Content-Type**: Not defined
 - **Accept**: */*


### HTTP response details
| Status code | Description | Response headers |
|-------------|-------------|------------------|
|**204** | No Content |  -  |
|**400** | Bad Request |  -  |
|**401** | Unauthorized |  -  |
|**403** | Forbidden |  -  |
|**404** | Not Found |  -  |
|**500** | Internal Server Error |  -  |

[[Back to top]](#) [[Back to API list]](../README.md#documentation-for-api-endpoints) [[Back to Model list]](../README.md#documentation-for-models) [[Back to README]](../README.md)

