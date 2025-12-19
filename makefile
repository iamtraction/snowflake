.PHONY: all clean lint test build

all: clean lint test


clean:
	@echo "\n▶ Cleaning build artifacts..."
	@rm -rf dist &>/dev/null
	@echo ✔ Done

lint:
	@echo "\n▶ Linting code..."
	@npm run lint
	@echo ✔ Done

test: lint
	@echo "\n▶ Running unit tests..."
	@npm test
	@echo ✔ Done

build:
	@echo "\n▶ Building..."
	@npm run build
	@echo ✔ Done
