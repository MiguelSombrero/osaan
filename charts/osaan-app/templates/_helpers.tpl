{{- define "osaan-app.name" -}}
{{- .Values.name | required ".Values.name is required" }}
{{- end }}

{{- define "osaan-app.configMapName" -}}
{{- printf "%s-config" .Values.name }}
{{- end }}

{{/* No default: an app without a tag fails to render instead of running "latest". */}}
{{- define "osaan-app.imageTag" -}}
{{- .Values.image.tag | required (printf "no image tag for %s: set image.tag" .Values.name) }}
{{- end }}
