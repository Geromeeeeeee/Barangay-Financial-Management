import '../styles/button.css'
import '../styles/pagination.css'

export default function Pagination ({setCurrentPage, currentPage, totalPages}) {
    return(
        <div className="pagination">
            <button
                type="button"
                onClick={() => setCurrentPage(page => page - 1)}
                disabled={currentPage === 1}
                className='filter-clear button-neutral'
            >
                Previous
            </button>

            <span>
                Page {currentPage} of {totalPages}
            </span>

            <button
                type="button"
                onClick={() => setCurrentPage(page => page + 1)}
                disabled={currentPage >= totalPages}
                className='filter-clear button-neutral'
            >
                Next
            </button>
        </div>
    )
}