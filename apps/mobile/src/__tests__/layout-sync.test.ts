import AsyncStorage from "@react-native-async-storage/async-storage";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import { storageKey, useHomeLayout } from "@/lib/homeLayout";

const mockGet = jest.fn();
const mockPut = jest.fn();
jest.mock("@/api/client", () => ({ api: { GET: (p: string) => mockGet(p), PUT: (p: string, o: unknown) => mockPut(p, o) }, send: (x: Promise<unknown>) => x }));

const SECTIONS = [{ id: "a" }, { id: "b" }];
const server = (...ids: string[]) => ({ schemaVersion: 1, templateId: "home-default", templateVersion: 1, dashboardId: "home", instances: ids.map((id) => ({ instanceId: id, typeId: id, schemaVersion: 1, size: "m", hidden: false })) });
const dirty = `${storageKey("p1")}:dirty`;

beforeEach(async () => { await AsyncStorage.clear(); mockGet.mockReset(); mockPut.mockReset(); });

it("takes the server's arrangement, and keeps a change that has not arrived yet", async () => {
  mockGet.mockResolvedValue({ layout: server("b", "a"), revision: "1" });
  mockPut.mockRejectedValue(new Error("down"));
  const one = await renderHook(() => useHomeLayout("p1", SECTIONS, [], true));
  await waitFor(() => expect(one.result.current.visible).toEqual(["b", "a"]));
  await act(async () => { one.result.current.up("a"); });
  await waitFor(async () => expect(await AsyncStorage.getItem(dirty)).toBe("1"));
  await one.unmount();
  mockPut.mockReset();
  mockPut.mockResolvedValueOnce({ ok: false, revision: "4" }).mockResolvedValueOnce({ ok: true, revision: "5" });
  const two = await renderHook(() => useHomeLayout("p1", SECTIONS, [], true));
  await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(2));
  expect(mockPut.mock.calls[1][1].body.revision).toBe("4");
  expect(two.result.current.visible).toEqual(["a", "b"]);
});

it("stays on the phone when the server has no such route, and never calls it for a guest", async () => {
  mockGet.mockRejectedValue(new Error("404"));
  const guest = await renderHook(() => useHomeLayout("guest", SECTIONS, [], false));
  await act(async () => { guest.result.current.up("b"); });
  expect(mockGet).not.toHaveBeenCalled();
  expect(mockPut).not.toHaveBeenCalled();
  const signed = await renderHook(() => useHomeLayout("p1", SECTIONS, [], true));
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(1));
  expect(signed.result.current.visible).toEqual(["a", "b"]);
});
