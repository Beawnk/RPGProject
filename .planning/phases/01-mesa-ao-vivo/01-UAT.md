---
status: complete
phase: 01-mesa-ao-vivo
source: [01-VERIFICATION.md]
started: 2026-12-17T21:00:00Z
updated: 2026-12-17T22:25:00Z
---

## Current Test

[testing complete]

## Tests

### 1. Cartão de prévia do convite com nome de mesa de 60 e de mestre de 32 caracteres sem espaço
expected: quebra dentro dos 440px, sem rolagem horizontal (backstop 01-04)
result: pass
evidence: checklist solo da autora em 2026-12-17, item "Convite 4" ("Fora isso tudo certo")

### 2. Narração de 8.000 caracteres e URL de 300 sem espaço
expected: ficam dentro da coluna de 720px (backstop 01-07)
result: pass
evidence: checklist solo da autora em 2026-12-17, item "Feed 5"; print da URL longa quebrando na coluna

### 3. Nome de 32 caracteres sem espaço no cabeçalho da mensagem
expected: quebra sem empurrar o horário para fora (backstop 01-07)
result: pass
evidence: checklist solo da autora em 2026-12-17, item "Feed 5" (nome de 32 letras sem espaço)

### 4. Nome de 32 caracteres na lista de participantes (lateral e Sheet)
expected: uma linha só, com reticências (backstop 01-10)
result: pass
evidence: checklist solo da autora em 2026-12-17, itens "Conexão e presença 4 e 5"

### 5. Proibição da CSP da web sem teste automatizado (01-02)
expected: decisão da autora: observação em produção basta, ou adicionar teste de regressão
result: pass
evidence: a autora escolheu o teste (2026-12-17); apps/desktop/src/webHeaders.test.ts (e143afd) fixa a CSP e os cabeçalhos de public/_headers; 4 testes passam e 2 falham quando a CSP é enfraquecida de propósito

## Summary

total: 5
passed: 5
issues: 0
pending: 0
skipped: 0
blocked: 0

## Gaps

[none]
