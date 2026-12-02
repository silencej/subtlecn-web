.PHONY: dev test build deploy

dev:
	npm run dev -- --host 0.0.0.0 --port 40001 --strictPort

test:
	npm test

build:
	npm run build

deploy: build
	@test -n "$(OSS_BUCKET)" || { echo "Set OSS_BUCKET to the destination bucket name." >&2; exit 2; }
	@command -v ossutil >/dev/null 2>&1 || { echo "Install and configure ossutil before deploying." >&2; exit 2; }
	ossutil sync ./dist/ "oss://$(OSS_BUCKET)/"
