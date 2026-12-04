const config = (await import("virtual:config")).default;
const words = (await import("./words.txt", { with: { type: "json" } })).default;
console.log("config:", JSON.stringify(config));
console.log("words:", JSON.stringify(words));
