# Kaffe — local commands. `make help` lists them.
.DEFAULT_GOAL := help
SHELL := /bin/bash

RUN_DIR      := .tools
DEV_PID      := $(RUN_DIR)/dev.pid
DEV_LOG      := $(RUN_DIR)/dev.log
PREVIEW_PID  := $(RUN_DIR)/preview.pid
PREVIEW_LOG  := $(RUN_DIR)/preview.log
DEV_PORT     := 5173
PREVIEW_PORT := 4173
# Port the app listens on (make run)
PORT ?= 5173

.PHONY: help setup run install dev up down stop restart status logs preview preview-up preview-down test test-watch coverage roast-watch sync-status sync-watch mcp typecheck build check e2e clean

help: ## Show this help
	@grep -E '^[a-zA-Z_-]+:.*?## ' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-14s\033[0m %s\n", $$1, $$2}'

node_modules: package-lock.json
	npm ci
	@touch node_modules

install: node_modules ## Install dependencies (npm ci)

setup: install ## Same as install (the factory's name for it)

run: node_modules ## Start the app at http://127.0.0.1:5173/ (PORT=… to change; Ctrl+C to stop)
	npx vite --host 127.0.0.1 --port $(PORT) --strictPort

dev: node_modules ## Run the dev server in the foreground (Ctrl+C to stop). Includes the local AI coach if .env has a provider key (see docs/AI-COACH.md)
	npx vite --port $(DEV_PORT) --strictPort

up: node_modules ## Start the dev server in the background → http://localhost:5173
	@mkdir -p $(RUN_DIR)
	@if [ -f $(DEV_PID) ] && kill -0 $$(cat $(DEV_PID)) 2>/dev/null; then \
		echo "Already running (pid $$(cat $(DEV_PID))) → http://localhost:$(DEV_PORT)"; \
	else \
		nohup npx vite --port $(DEV_PORT) --strictPort > $(DEV_LOG) 2>&1 & echo $$! > $(DEV_PID); \
		for i in $$(seq 1 30); do curl -s -o /dev/null http://localhost:$(DEV_PORT) && break; sleep 0.5; done; \
		echo "Dev server up (pid $$(cat $(DEV_PID))) → http://localhost:$(DEV_PORT)  ·  logs: make logs  ·  stop: make down"; \
	fi

down: ## Stop background dev and preview servers
	@for f in $(DEV_PID) $(PREVIEW_PID); do \
		if [ -f $$f ]; then \
			pid=$$(cat $$f); pkill -P $$pid 2>/dev/null; kill $$pid 2>/dev/null && echo "Stopped pid $$pid ($$f)"; rm -f $$f; \
		fi; \
	done
	@# Fallback: whatever still listens on the ports (not clients such as a browser tab)
	@for p in $(DEV_PORT) $(PREVIEW_PORT); do \
		pids=$$(lsof -ti tcp:$$p -sTCP:LISTEN 2>/dev/null); [ -n "$$pids" ] && kill $$pids && echo "Freed port $$p"; true; \
	done

stop: down ## Alias for down

restart: down up ## Restart the background dev server

status: ## Show what is running
	@for p in $(DEV_PORT) $(PREVIEW_PORT); do \
		if lsof -ti tcp:$$p -sTCP:LISTEN >/dev/null 2>&1; then echo "port $$p: running → http://localhost:$$p"; else echo "port $$p: stopped"; fi; \
	done

logs: ## Follow the background dev server log
	@tail -f $(DEV_LOG)

preview: build ## Build and serve the production bundle in the foreground (what GitHub Pages serves)
	npx vite preview --host --port $(PREVIEW_PORT) --strictPort

preview-up: build ## Build and serve the production bundle in the background → http://localhost:4173
	@mkdir -p $(RUN_DIR)
	@nohup npx vite preview --host --port $(PREVIEW_PORT) --strictPort > $(PREVIEW_LOG) 2>&1 & echo $$! > $(PREVIEW_PID)
	@for i in $$(seq 1 30); do curl -s -o /dev/null http://localhost:$(PREVIEW_PORT) && break; sleep 0.5; done
	@echo "Preview up → http://localhost:$(PREVIEW_PORT)  ·  stop: make down"

test: node_modules ## Run unit tests once
	npm test

test-watch: node_modules ## Run unit tests in watch mode
	npm run test:watch

coverage: node_modules ## Unit tests with a coverage report (HTML in coverage/index.html)
	npm run coverage

roast-watch: ## Record files Kaffelogic Studio writes during a roast (Ctrl+C to stop) → .tools/studio-watch.log
	node scripts/watch-studio.mjs

sync-status: node_modules ## Roaster sync: summarize the Studio sync folder + changes since last run (read-only) → local/sync/
	npx vite-node services/roaster-sync/cli.ts status

sync-watch: node_modules ## Roaster sync: stream sync-folder changes to stdout + local/sync/journal.jsonl (Ctrl+C to stop)
	npx vite-node services/roaster-sync/cli.ts watch

mcp: node_modules ## Local read-only MCP server over stdio (files limited to $$KAFFE_MCP_ROOT or the current dir); see docs/AI-COACH.md
	npx vite-node services/kaffe-mcp/index.ts

typecheck: node_modules ## TypeScript check
	npx tsc -b

build: node_modules ## Production build into dist/
	npm run build

check: typecheck test build ## Everything CI runs (typecheck, tests, build) + a key-leak check on dist/
	@! grep -rqE "OPENAI_API_KEY|ANTHROPIC_API_KEY|GEMINI_API_KEY|NVIDIA_API_KEY|sk-[A-Za-z0-9_-]{20,}|sk-ant-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{30,}|nvapi-[A-Za-z0-9_-]{20,}" dist || (echo "Secret-looking string found in dist/" && exit 1)
	@echo "All checks passed."

e2e: node_modules ## Playwright smoke tests against the production build (first run: npx playwright install chromium)
	npm run e2e

clean: down ## Stop servers and remove build output
	rm -rf dist $(RUN_DIR)/*.log $(RUN_DIR)/*.pid tsconfig.tsbuildinfo
