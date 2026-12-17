args <- commandArgs(trailingOnly = TRUE)
if (length(args) != 1) stop("Usage: gcdkit_spider_reference.R output.tsv")
invisible(capture.output(suppressPackageStartupMessages(library(GCDkit))))
options(gcd.shut.up = TRUE, gcd.menus = "")
invisible(capture.output(models <- GCDkit:::selectNorm(".", multiple = TRUE)))
audit_rows <- list()
for (name in names(models)) {
    reference <- models[[name]]
    elements <- names(reference)
    samples <- rbind(Sample10 = rep(10, length(elements)), Sample20 = rep(20, length(elements)))
    colnames(samples) <- elements
    normalizer <- matrix(reference, nrow = 1, dimnames = list(name, elements))
    normalized <- tryCatch(spider(samples, normalizer, plot = FALSE), error = function(error) NULL)
    if (is.null(normalized)) next
    for (element in elements) {
        column <- paste0(element, "N")
        if (!column %in% colnames(normalized)) next
        audit_rows[[length(audit_rows) + 1]] <- data.frame(model = name, element = element,
            reference = unname(reference[element]), sample10 = normalized[1, column],
            sample20 = normalized[2, column])
    }
}
write.table(do.call(rbind, audit_rows), args[1], sep = "\t", row.names = FALSE, quote = FALSE, na = "NA")
