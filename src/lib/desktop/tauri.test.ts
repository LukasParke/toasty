import { describe, expect, it, vi, beforeEach, afterEach } from "vitest"

// Dynamic import is deliberate here: each test needs a fresh module instance so
// vi.resetModules + vi.doMock rebind the Tauri bridge's own imports. A static
// import would capture the un-mocked bindings before the mocks exist.

const listenCalls: { event: string; handler: unknown }[] = []

describe("desktop bridge", () => {
	async function importBridge() {
		return import("./tauri")
	}

	beforeEach(() => {
		listenCalls.length = 0
		vi.resetModules()
		vi.unstubAllGlobals()
		vi.doMock("@tauri-apps/api/core", () => ({
			invoke: vi.fn(async (command: string, args?: unknown) => ({ command, args })),
		}))
		vi.doMock("@tauri-apps/api/event", () => ({
			listen: vi.fn(async (event: string, handler: unknown) => {
				listenCalls.push({ event, handler })
				return vi.fn()
			}),
		}))
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("reports web mode when the Tauri runtime is absent", async () => {
		const { isDesktop } = await importBridge()
		expect(isDesktop()).toBe(false)
	})

	it("rejects file operations outside the desktop shell", async () => {
		const { desktop } = await importBridge()
		await expect(desktop.scanWorkspace("/tmp")).rejects.toThrow(/requires the Toasty desktop app/)
		await expect(desktop.writeFile("/x", "y")).rejects.toThrow(/Writing files/)
		await expect(desktop.onWorkspaceChanged(() => {})).rejects.toThrow(/Watching files/)
	})

	it("forwards commands with arguments when running inside Tauri", async () => {
		vi.stubGlobal("window", { __TAURI_INTERNALS__: {} })
		const core = await import("@tauri-apps/api/core")
		const invokeSpy = vi.mocked(core.invoke)
		const { isDesktop, desktop } = await importBridge()

		expect(isDesktop()).toBe(true)

		await desktop.scanWorkspace("/repo")
		expect(invokeSpy).toHaveBeenCalledWith("scan_workspace", { root: "/repo" })

		await desktop.readFile("/repo/a.yaml")
		expect(invokeSpy).toHaveBeenLastCalledWith("read_file", { path: "/repo/a.yaml" })

		await desktop.writeFile("/repo/a.yaml", "openapi: 3.1.0")
		expect(invokeSpy).toHaveBeenLastCalledWith("write_file", { path: "/repo/a.yaml", content: "openapi: 3.1.0" })

		await desktop.pickFolder()
		expect(invokeSpy).toHaveBeenLastCalledWith("pick_folder")

		await desktop.indexSpecs(["/repo/a.yaml"])
		expect(invokeSpy).toHaveBeenLastCalledWith("index_specs", { paths: ["/repo/a.yaml"] })

		await desktop.watchWorkspace("/repo")
		expect(invokeSpy).toHaveBeenLastCalledWith("watch_workspace", { root: "/repo" })
	})

	it("subscribes to workspace change events and returns an unlistener", async () => {
		vi.stubGlobal("window", { __TAURI_INTERNALS__: {} })
		const { desktop } = await importBridge()

		const handler = vi.fn()
		const unlisten = await desktop.onWorkspaceChanged(handler)
		expect(typeof unlisten).toBe("function")

		const registered = listenCalls.find((call) => call.event === "ws-changed")?.handler as (
			event: { payload: { paths?: string[] } },
		) => void
		registered({ payload: { paths: ["/repo/b.yaml"] } })
		expect(handler).toHaveBeenCalledWith(["/repo/b.yaml"])
	})
})
