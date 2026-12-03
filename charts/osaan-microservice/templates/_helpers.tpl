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
The image tag. There is no default: Argo CD sets image.tag from images.yaml on
the osaan-dev-images branch (cluster-verify sets it for a local build), and an
app without one fails to render instead of running whatever "latest" is.
*/}}
{{- define "osaan-microservice.imageTag" -}}
{{- .Values.image.tag | required (printf "no image tag for %s: set image.tag" .Values.name) }}
{{- end }}
