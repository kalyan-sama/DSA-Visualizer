# Quick sort implementation using Python (last element as pivot)


def quick_sort(arr, low=0, high=None):
    if high is None:
        high = len(arr) - 1

    if low < high:
        # Put the pivot in its final place and get its index
        pivot_index = partition(arr, low, high)

        # Sort the values on the left and right of the pivot
        quick_sort(arr, low, pivot_index - 1)
        quick_sort(arr, pivot_index + 1, high)

    return arr


def partition(arr, low, high):
    # Pick the last value as the pivot
    pivot = arr[high]
    i = low  # start of the smaller-value group

    for j in range(low, high):
        # Move smaller values to the left group
        if arr[j] < pivot:
            arr[i], arr[j] = arr[j], arr[i]
            i += 1

    # Put the pivot between the two groups
    arr[i], arr[high] = arr[high], arr[i]
    return i


if __name__ == "__main__":
    unsorted_array = [8, 3, 9, 1, 7, 2]
    print("Unsorted array:", unsorted_array)

    sorted_array = quick_sort(unsorted_array.copy())
    print("Sorted array:", sorted_array)
