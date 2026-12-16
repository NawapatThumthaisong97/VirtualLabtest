# แอปที่อาจารย์ลืมลงไลบรารี — บนเครื่องตัวเองมี flask แต่ใน image ไม่มี
from flask import Flask

app = Flask(__name__)


@app.get("/")
def index():
    return "hello"


app.run(host="0.0.0.0", port=3001)
