args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 2) stop("Usage: gcdkit_spider_plot_order.R output.pdf output.tsv")
invisible(capture.output(suppressPackageStartupMessages(library(GCDkit))))
options(gcd.shut.up = TRUE, gcd.menus = "")
invisible(capture.output(models <- GCDkit:::selectNorm(".", multiple = TRUE)))
names_to_check <- c("Primitive mantle (McDonough & Sun 1995)", "EMORB (Sun & McDonough 1989)",
                    "OIB (Sun & McDonough 1989)", "Upper Continental Crust (Taylor & McLennan 1995)",
                    "Lower Continental Crust (Taylor & McLennan 1995)", "Bulk Continental Crust (Taylor & McLennan 1995)")
pdf(args[1], width = 14, height = 6)
rows <- list()
for (model in names_to_check) {
    reference <- models[[model]]
    if (is.null(reference)) stop(paste("Model unavailable:", model))
    rock <- rbind(Sample1 = rep(10, length(reference)), Sample2 = rep(20, length(reference)))
    colnames(rock) <- names(reference)
    norm <- matrix(reference, nrow = 1, dimnames = list(model, names(reference)))
    spider(rock, norm, ymin = 0.01, ymax = 1000, new = FALSE)
    axis <- get("sheet", envir = .GlobalEnv)$demo$template$mtext1$text
    rows[[length(rows) + 1]] <- data.frame(model = model, position = seq_along(axis), label = as.character(axis))
}
dev.off()
write.table(do.call(rbind, rows), args[2], sep = "\t", row.names = FALSE, quote = FALSE)
