const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Lưu dữ liệu vào file txt (mỗi dòng là 1 user dạng JSON).
// Có thể đổi đường dẫn bằng biến môi trường DATA_FILE.
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, "users.txt");

function loadUsers() {
  if (!fs.existsSync(DATA_FILE)) return [];
  return fs
    .readFileSync(DATA_FILE, "utf8")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => JSON.parse(line));
}

let users = loadUsers();

function saveUsers() {
  const tmp = DATA_FILE + ".tmp";
  fs.writeFileSync(tmp, users.map((u) => JSON.stringify(u)).join("\n") + (users.length ? "\n" : ""));
  fs.renameSync(tmp, DATA_FILE); // ghi nguyên tử, tránh hỏng file
}

// Validate dữ liệu, trả về thông báo lỗi hoặc null
function validate({ name, age, email }) {
  if (typeof name !== "string" || !name) return "Tên không được để trống";
  if (name.length < 2) return "Tên phải có ít nhất 2 ký tự";
  if (age === undefined || age === null || age === "") return "Tuổi không được để trống";
  if (typeof age !== "number" && Number.isNaN(Number(age))) return "Tuổi phải là số";
  if (Number(age) < 0) return "Tuổi phải >= 0";
  if (typeof email !== "string" || !email) return "Email không được để trống";
  if (!/^\S+@\S+\.\S+$/.test(email)) return "Email không hợp lệ";
  return null;
}

const trimStr = (v) => (typeof v === "string" ? v.trim() : v);

// GET: danh sách (phân trang + tìm kiếm)
app.get("/api/users", (req, res) => {
  let page = parseInt(req.query.page) || 1;
  let limit = parseInt(req.query.limit) || 5;
  if (page < 1) page = 1;
  if (limit < 1) limit = 5;
  if (limit > 100) limit = 100;

  const search = (req.query.search || "").trim().toLowerCase();
  const filtered = search
    ? users.filter((u) =>
        [u.name, u.email, u.address].some((f) => (f || "").toLowerCase().includes(search))
      )
    : users;

  const total = filtered.length;
  const skip = (page - 1) * limit;
  res.json({
    page,
    limit,
    total,
    totalPages: Math.ceil(total / limit),
    data: filtered.slice(skip, skip + limit),
  });
});

// POST: tạo user
app.post("/api/users", (req, res) => {
  const body = req.body || {};
  const data = {
    name: trimStr(body.name),
    age: body.age,
    email: trimStr(body.email),
    address: trimStr(body.address),
  };

  const err = validate(data);
  if (err) return res.status(400).json({ error: err });

  if (users.some((u) => u.email === data.email)) {
    return res.status(400).json({ error: "Email đã tồn tại" });
  }

  const newUser = { _id: crypto.randomUUID(), ...data, age: Number(data.age) };
  users.push(newUser);
  saveUsers();
  res.status(201).json({ message: "Tạo người dùng thành công", data: newUser });
});

// PUT: cập nhật user (chỉ cập nhật trường được gửi lên)
app.put("/api/users/:id", (req, res) => {
  const user = users.find((u) => u._id === req.params.id);
  if (!user) return res.status(404).json({ error: "Không tìm thấy người dùng" });

  const body = req.body || {};
  const merged = { ...user };
  for (const f of ["name", "age", "email", "address"]) {
    if (body[f] !== undefined) merged[f] = trimStr(body[f]);
  }

  const err = validate(merged);
  if (err) return res.status(400).json({ error: err });

  if (users.some((u) => u.email === merged.email && u._id !== user._id)) {
    return res.status(400).json({ error: "Email đã tồn tại" });
  }

  merged.age = Number(merged.age);
  Object.assign(user, merged);
  saveUsers();
  res.json({ message: "Cập nhật người dùng thành công", data: user });
});

// DELETE: xóa user
app.delete("/api/users/:id", (req, res) => {
  const idx = users.findIndex((u) => u._id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Không tìm thấy người dùng" });

  users.splice(idx, 1);
  saveUsers();
  res.json({ message: "Xóa người dùng thành công" });
});

// Start server
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}, data file: ${DATA_FILE}`);
});
