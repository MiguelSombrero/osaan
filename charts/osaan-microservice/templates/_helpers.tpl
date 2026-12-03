{{- define "osaan-microservice.name" -}}
{{- .Values.name | required ".Values.name is required" }}
{{- end }}

{{- define "osaan-microservice.svcName" -}}
{{- .Values.svcName | required ".Values.svcName is required" }}
{{- end }}

{{- define "osaan-microservice.configMapName" -}}
{{- printf "%s-config" .Values.name }}
{{- end }}

{{/*
The image tag: image.tag when it is set (cluster-verify sets it for a local
build), else the commit tag that images.yaml on the osaan-dev-images branch
records for this app under images.<name>. There is no default: an app with no
tag fails to render instead of running whatever "latest" is.
*/}}
{{- define "osaan-microservice.imageTag" -}}
{{- .Values.image.tag | default (get (.Values.images | default dict) .Values.name) | required (printf "no image tag for %s: set image.tag, or record it under images.%s in images.yaml" .Values.name .Values.name) }}
{{- end }}
