import { describe, expect, it } from "vitest"
import { parse as parseYaml } from "yaml"
import { importSpecDocument } from "./import"
import type { ContentState } from "$lib/model/types"

const EMPTY: ContentState = { documents: {}, components: {}, paths: {}, operations: {}, parameters: {} }

const RICH_YAML = `
openapi: 3.1.0
info:
  title: Rich
  version: 3.2.1
servers:
  - url: ''
  - url: https://real.example.com
    description: Real
security:
  - bearerAuth: []
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
  schemas:
    Thing:
      type: object
      properties:
        size:
          type: integer
paths:
  /things:
    get:
      operationId: listThings
      tags: [things, public]
      deprecated: true
      parameters:
        - name: verbose
          in: query
          schema:
            type: boolean
        - $ref: '#/components/parameters/missing'
      responses:
        '204':
          description: no content
`

const result = importSpecDocument(EMPTY, "rich.yaml", parseYaml(RICH_YAML))

describe("importer extras", () => {
	it("imports security schemes onto the document", () => {
		expect(result.content.documents[result.documentId].securitySchemes).toMatchObject({
			bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
		})
	})

	it("imports global security requirements", () => {
		expect(result.content.documents[result.documentId].security).toEqual([{ bearerAuth: [] }])
	})

	it("filters blank server URLs but keeps described ones", () => {
		const servers = result.content.documents[result.documentId].servers
		expect(servers).toHaveLength(1)
		expect(servers[0]).toEqual({ url: "https://real.example.com", description: "Real" })
	})

	it("preserves operationId, tags and deprecated flags", () => {
		const operation = Object.values(result.content.operations)[0]
		expect(operation.operationId).toBe("listThings")
		expect(operation.tags).toEqual(["things", "public"])
		expect(operation.deprecated).toBe(true)
	})

	it("creates entities for inline parameters in declaration order", () => {
		const operation = Object.values(result.content.operations)[0]
		expect(operation.parameterIds).toHaveLength(1)
		const inline = result.content.parameters[operation.parameterIds[0]]
		expect(inline).toMatchObject({ name: "verbose", in: "query", required: false })
		expect(inline.value).toMatchObject({ kind: "boolean" })
	})

	it("warns about unknown parameter refs instead of failing", () => {
		expect(result.summary.warnings.some((warning) => warning.includes("missing"))).toBe(true)
	})

	it("imports response entries with their status keys", () => {
		const operation = Object.values(result.content.operations)[0]
		expect(operation.responses.map((response) => response.status)).toEqual(["204"])
	})
})
