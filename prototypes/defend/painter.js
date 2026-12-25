export function createPainter(pen, images) {
  return {
    pen,
    ellipse(x, y, radiusX, radiusY, color) {
      pen.beginPath();
      pen.ellipse(x, y, Math.max(0, radiusX), Math.max(0, radiusY), 0, 0, Math.PI * 2);
      pen.fillStyle = color;
      pen.fill();
    },
    ring(x, y, radiusX, radiusY, width, color) {
      pen.beginPath();
      pen.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
      pen.lineWidth = width;
      pen.strokeStyle = color;
      pen.stroke();
    },
    shape(points, color, outline = "#120d19") {
      pen.beginPath();
      points.forEach(([x, y]) => pen.lineTo(x, y));
      pen.closePath();
      pen.fillStyle = color;
      pen.fill();
      pen.lineWidth = 5;
      pen.lineJoin = "round";
      pen.strokeStyle = outline;
      pen.stroke();
    },
    curve([startX, startY], [bendX, bendY], [endX, endY], width, color) {
      pen.beginPath();
      pen.moveTo(startX, startY);
      pen.quadraticCurveTo(bendX, bendY, endX, endY);
      pen.lineWidth = width;
      pen.lineCap = "round";
      pen.strokeStyle = color;
      pen.stroke();
    },
    standing(name, x, y, size) {
      const image = images[name];
      const scale = size / Math.max(image.width, image.height);
      const width = image.width * scale;
      const height = image.height * scale;
      pen.drawImage(image, x - width / 2, y - height, width, height);
    },
    meter(x, y, width, height, fraction, color) {
      pen.fillStyle = "#120d19";
      pen.fillRect(x, y, width, height);
      pen.fillStyle = color;
      pen.fillRect(x, y, width * fraction, height);
    },
    label(text, x, y, size, color) {
      pen.font = `bold ${size}px monospace`;
      pen.textAlign = "center";
      pen.lineWidth = size / 4;
      pen.lineJoin = "round";
      pen.strokeStyle = "#120d19";
      pen.strokeText(text, x, y);
      pen.fillStyle = color;
      pen.fillText(text, x, y);
    },
    note(text, x, y, color) {
      pen.font = "13px monospace";
      pen.textAlign = "left";
      pen.fillStyle = color;
      pen.fillText(text, x, y);
    },
  };
}
