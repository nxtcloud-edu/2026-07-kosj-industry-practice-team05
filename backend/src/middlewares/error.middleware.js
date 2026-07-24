function errorMiddleware(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  const isMalformedJson =
    error?.type === "entity.parse.failed" ||
    (error instanceof SyntaxError &&
      (error?.status === 400 || error?.statusCode === 400) &&
      /JSON/i.test(error.message || ""));
  const statusCode = Number.isInteger(error?.statusCode)
    ? error.statusCode
    : isMalformedJson
      ? 400
      : 500;
  const message = isMalformedJson
    ? "요청 형식을 확인하고 다시 시도해주세요."
    : error?.statusCode
      ? error.message
      : "요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.";

  if (statusCode >= 500) {
    console.error(error);
  }

  const payload = {
    error: true,
    message,
  };

  if (error.categories) {
    payload.categories = error.categories;
  }

  res.status(statusCode).json(payload);
}

module.exports = errorMiddleware;
